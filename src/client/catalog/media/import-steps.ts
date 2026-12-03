// What the Media page's Scan folders panel shows: whether it is the first
// folder's place, the scan's button, its three steps (which is working, which
// is done and what it found) and what the last scan came to. Pure, so it is
// tested without a page. A scan is the job kind "import" inside the app.

import type { Job } from "../api.ts";
import { whenShort } from "../recent-words.ts";

export type StepKind = "scan" | "extract" | "classify";

export const STEPS: Array<{ kind: StepKind; title: string; body: string }> = [
	{
		kind: "scan",
		title: "Find files",
		body: "Looks through every media folder for new, changed, moved and missing files.",
	},
	{
		kind: "extract",
		title: "Read files",
		body: "Reads dates, devices and any Content Credentials inside the files not read yet.",
	},
	{
		kind: "classify",
		title: "Suggest source types",
		body: "Suggests how each was made. A source type a person set is kept.",
	},
];

export interface StepView {
	kind: StepKind;
	n: number;
	title: string;
	body: string;
	state: "idle" | "waiting" | "active" | "done";
	/** How far along, 0 to 100; null when it cannot be told. */
	pct: number | null;
	status: string;
	/** The file it is on. */
	file: string;
}

type Counts = Record<string, number | undefined>;
interface ScanResult {
	counts?: Counts;
	skipped?: number;
}
interface ReadResult {
	contents?: number;
	written?: number;
}
interface ClassifyResult {
	examined?: number;
	changed?: number;
}
interface ImportResult {
	scan?: ScanResult | null;
	extract?: ReadResult | null;
	classify?: ClassifyResult | null;
	cancelled?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

function scanText(s: ScanResult): string {
	const c = s.counts ?? {};
	const bits = [
		c.newAssets ? `${c.newAssets} new` : null,
		c.newVersions ? `${c.newVersions} changed` : null,
		c.moved ? `${c.moved} moved` : null,
		c.gone ? `${c.gone} missing` : null,
	].filter(Boolean);
	return `${plural(c.files ?? 0, "file")} looked at${bits.length ? `: ${bits.join(", ")}` : ", nothing new"}`;
}

const readText = (r: ReadResult) => `${plural(r.contents ?? 0, "file")} read`;

const classifyText = (k: ClassifyResult) =>
	`${plural(k.changed ?? 0, "suggestion")} across ${plural(k.examined ?? 0, "asset")}`;

/** Each step's own result from a finished job, by step. */
function resultsOf(job: Job | undefined): Partial<Record<StepKind, string>> {
	if (!job || job.state !== "done" || !job.result) return {};
	const r = job.result as Record<string, unknown>;
	const of = (i: ImportResult) => ({
		...(i.scan ? { scan: scanText(i.scan) } : {}),
		...(i.extract ? { extract: readText(i.extract) } : {}),
		...(i.classify ? { classify: classifyText(i.classify) } : {}),
	});
	if (job.kind === "import") return of(r as ImportResult);
	if (job.kind === "download" && r.import) return of(r.import as ImportResult);
	if (job.kind === "scan") return { scan: scanText(r as ScanResult) };
	if (job.kind === "extract") return { extract: readText(r as ReadResult) };
	if (job.kind === "classify")
		return { classify: classifyText(r as ClassifyResult) };
	return {};
}

/**
 * The three steps as they stand: from the job running, else the newest
 * finished job, else when each last ran (the catalog's runs).
 */
export function importSteps(
	jobs: Job[],
	lastRuns: Array<{
		kind: string;
		finishedAt: string | null;
		outcome: string | null;
	}>,
	now = new Date(),
): StepView[] {
	const running = jobs.find((j) => j.state === "running");
	const newest = jobs.find((j) => j.state !== "running");
	const done = running ? {} : resultsOf(newest);
	const runsAll = running?.kind === "import" || running?.kind === "download";
	const at = running?.progress?.step as StepKind | undefined;
	const current = runsAll
		? Math.max(
				0,
				STEPS.findIndex((s) => s.kind === at),
			)
		: STEPS.findIndex((s) => s.kind === running?.kind);
	return STEPS.map((s, i) => {
		const base = { ...s, n: i + 1, pct: 0 as number | null, file: "" };
		if (running && i === current) {
			const p = running.progress;
			const pct = p && p.total ? Math.round((p.done / p.total) * 100) : null;
			return {
				...base,
				state: "active",
				pct,
				status: p?.total ? `Working: ${p.done} of ${p.total}` : "Working…",
				file: p?.file ?? "",
			};
		}
		if (running && runsAll)
			return i < current
				? { ...base, state: "done", pct: 100, status: "Done" }
				: { ...base, state: "waiting", status: "Waiting" };
		if (done[s.kind])
			return { ...base, state: "done", pct: 100, status: done[s.kind]! };
		const last = lastRuns.find((r) => r.kind === s.kind);
		const status = !last?.finishedAt
			? "Not run yet"
			: last.outcome === "ok"
				? `Last run ${whenShort(last.finishedAt, now)}`
				: `Last run ${whenShort(last.finishedAt, now)} did not finish`;
		return { ...base, state: "idle", status };
	});
}

/** What the newest finished job came to, as the line under the steps. */
export type Outcome =
	| { tone: "done"; text: string; newFiles: number }
	| { tone: "stopped"; text: string }
	| { tone: "failed"; text: string };

const JOB_WORD: Record<string, string> = {
	scan: "Find files",
	extract: "Read files",
	classify: "Suggest source types",
	import: "Scan",
	download: "Download",
};

export function jobOutcome(job: Job | undefined): Outcome | null {
	if (!job || job.state === "running" || !JOB_WORD[job.kind]) return null;
	const word = JOB_WORD[job.kind];
	if (job.state === "failed")
		return {
			tone: "failed",
			text: `${word} failed${job.error ? `: ${job.error}` : "."}`,
		};
	if (job.state !== "done")
		return {
			tone: "stopped",
			text: `${word} stopped. What it finished is kept; run it again to do the rest.`,
		};
	const r = (job.result ?? {}) as Record<string, unknown>;
	const imported = (
		job.kind === "download" ? r.import : job.kind === "import" ? r : null
	) as ImportResult | null;
	if (imported?.cancelled)
		return {
			tone: "stopped",
			text: `${word} stopped part way. What it finished is kept; run it again to do the rest.`,
		};
	const c = (imported?.scan ??
		(job.kind === "scan" ? r : null)) as ScanResult | null;
	const counts = c?.counts ?? {};
	const newFiles = counts.newAssets ?? 0;
	const changed = counts.newVersions ?? 0;
	const placed = r.placed as { root: string; path: string } | undefined;
	const lead =
		job.kind === "download" && placed
			? `Downloaded to ${placed.root} / ${placed.path}.`
			: `${word} finished.`;
	const found =
		imported || job.kind === "scan"
			? newFiles || changed
				? ` ${[newFiles && plural(newFiles, "new file"), changed && `${changed} changed`].filter(Boolean).join(", ")}.`
				: " Nothing new."
			: "";
	return { tone: "done", text: `${lead}${found}`, newFiles };
}

/**
 * Which face the Scan folders panel shows: work running (the steps in full,
 * with progress), no media folder yet (adding the first one), or ready.
 */
export type PanelMode = "running" | "first-folder" | "ready";

export function panelMode(folders: number, jobs: Job[]): PanelMode {
	if (jobs.some((j) => j.state === "running")) return "running";
	return folders === 0 ? "first-folder" : "ready";
}

/**
 * What the Scan folders button says. After a scan that finished it offers
 * to scan again, as the quieter button: the outcome line is what comes next.
 */
export function scanButton(jobs: Job[]): { label: string; again: boolean } {
	const running = jobs.find((j) => j.state === "running");
	if (running)
		return {
			label: running.kind === "import" ? "Scanning…" : "Working…",
			again: false,
		};
	const newest = jobs.find((j) => j.state !== "running");
	const again =
		newest?.kind === "import" && jobOutcome(newest)?.tone === "done";
	return { label: again ? "Rescan folders" : "Scan folders", again };
}
