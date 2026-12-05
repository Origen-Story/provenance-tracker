// The project's work: Scan folders (find, read, suggest; the job kind
// "import"), each step alone, and a download. One runs at a time per
// project (the API refuses a second); while one runs the list is asked again
// every second, and when one ends the pages showing what it changed are
// refreshed.

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { media, type ProjectSummary, type UnfinishedRun } from "../api.ts";
import { whenShort, workLine } from "../recent-words.ts";
import { Button, FoldMark, InfoPanel, Problem } from "../ui.tsx";
import {
	importSteps,
	jobOutcome,
	panelMode,
	scanButton,
	type StepKind,
	type StepView,
} from "./import-steps.ts";
import { AddFolder } from "./Roots.tsx";

export const jobsKey = (projectId: string) => ["catalog", projectId, "jobs"];

const unfinishedKey = (projectId: string) => [
	"catalog",
	projectId,
	"unfinished-runs",
];

/** The project's jobs, newest first, kept fresh while one is running. */
export function useJobs(projectId: string) {
	const qc = useQueryClient();
	const q = useQuery({
		queryKey: jobsKey(projectId),
		queryFn: () => media.jobs(projectId),
		refetchInterval: (query) =>
			query.state.data?.jobs.some((j) => j.state === "running") ? 1000 : false,
	});
	// A job that has just ended changed the catalog: show what it did.
	const running = useRef<Set<string>>(new Set());
	useEffect(() => {
		const now = new Set(
			(q.data?.jobs ?? [])
				.filter((j) => j.state === "running")
				.map((j) => j.id),
		);
		const ended = [...running.current].some((id) => !now.has(id));
		running.current = now;
		if (ended) {
			qc.invalidateQueries({ queryKey: unfinishedKey(projectId) });
			qc.invalidateQueries({ queryKey: ["catalog", projectId, "summary"] });
			qc.invalidateQueries({ queryKey: ["catalog", projectId, "assets"] });
			qc.invalidateQueries({ queryKey: ["catalog", projectId, "asset"] });
			qc.invalidateQueries({
				queryKey: ["catalog", projectId, "credentials-on-the-web"],
			});
		}
	}, [q.data, projectId, qc]);
	return q;
}

const KIND: Record<string, string> = {
	scan: "Find files",
	extract: "Read files",
	classify: "Suggest source types",
	import: "Scan folders",
	download: "Download",
	sign: "Sign",
};

/** The catalog's run kinds, as the page names the work. */
const RUN_KIND: Record<string, string> = {
	scan: "Find files",
	extract: "Read files",
	classify: "Suggest source types",
	sign: "Signing",
	timeline: "Timeline import",
	migrate: "Migration",
};

/** Work done again where it stopped: a scan, read or classify keeps what it finished. */
const RESUMES = new Set(["scan", "extract", "classify"]);

/** The header's note of work in progress, linking to the Media page. */
export function WorkingNote({ projectId }: { projectId: string }) {
	const { data } = useJobs(projectId);
	const job = data?.jobs.find((j) => j.state === "running");
	if (!job) return null;
	return (
		<Link
			to={`/catalog/${projectId}/media`}
			className="no-underline text-xs font-semibold text-[#ffd27a] hover:text-white bg-[#3a2c0a] rounded-full px-3 py-1.5"
		>
			Working: {KIND[job.kind] ?? job.kind}
			{job.progress?.total
				? ` ${job.progress.done} of ${job.progress.total}`
				: "…"}
		</Link>
	);
}

/** A magnifier: looking through the media folders. */
export function ScanIcon() {
	return (
		<svg
			width="18"
			height="18"
			viewBox="0 0 18 18"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			aria-hidden="true"
		>
			<circle cx="7.5" cy="7.5" r="4.75" />
			<path d="M11 11l4.5 4.5" />
		</svg>
	);
}

type Work = StepKind | "import";

/**
 * Scan folders: the button that runs all three steps over every media
 * folder, and each step as it stands. With no media folder yet the panel is
 * where the first one is added, so the page's first job is its biggest thing.
 */
export function ScanPanel({
	projectId,
	summary,
}: {
	projectId: string;
	summary: ProjectSummary;
}) {
	const qc = useQueryClient();
	const { data, error, dataUpdatedAt } = useJobs(projectId);
	const jobs = data?.jobs ?? [];
	const running = jobs.find((j) => j.state === "running");
	const newest = jobs.find((j) => j.state !== "running");
	// The job this page started. The server keeps jobs in memory: if it
	// restarted, a list fetched after the start no longer has it, even when
	// the job was cut off before it wrote anything to the catalog.
	const [started, setStarted] = useState<{ id: string; at: number } | null>(
		null,
	);
	const unfinished = useQuery({
		queryKey: unfinishedKey(projectId),
		queryFn: () => media.unfinishedRuns(projectId),
	});
	const vanished =
		(unfinished.data?.runs.length ?? 0) === 0 &&
		started !== null &&
		dataUpdatedAt > started.at &&
		!jobs.some((j) => j.id === started.id);
	const start = useMutation({
		mutationFn: (kind: Work) => media.start(projectId, kind),
		onSuccess: (r) => {
			setStarted({ id: r.job.id, at: Date.now() });
			qc.invalidateQueries({ queryKey: jobsKey(projectId) });
		},
	});
	const cancel = useMutation({
		mutationFn: (id: string) => media.cancel(projectId, id),
		onSuccess: () => qc.invalidateQueries({ queryKey: jobsKey(projectId) }),
	});
	const steps = importSteps(jobs, summary.lastRuns);
	const outcome = running ? null : jobOutcome(newest);
	const mode = panelMode(summary.roots.length, jobs);
	const button = scanButton(jobs);

	return (
		<section
			aria-labelledby="scan"
			className="bg-card-bg border border-border rounded-xl p-7 space-y-5"
		>
			{mode === "first-folder" ? (
				<FirstFolder projectId={projectId} />
			) : (
				<>
					<div className="flex flex-wrap items-center justify-between gap-5">
						<div className="max-w-2xl space-y-1.5">
							<h2 id="scan" className="text-2xl text-text-primary">
								Scan folders
							</h2>
							<p className="text-[15px] leading-normal text-text-primary/80">
								Looks through your media folders for new and changed files,
								reads what is inside them, and suggests a source type for each.
								Files stay where they are.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-3">
							{running ? (
								<>
									<Button disabled size="lg">
										{button.label}
									</Button>
									<Button
										onClick={() => cancel.mutate(running.id)}
										disabled={cancel.isPending}
									>
										{cancel.isPending ? "Stopping…" : "Stop"}
									</Button>
								</>
							) : (
								<Button
									variant={button.again ? "secondary" : "primary"}
									size="lg"
									onClick={() => start.mutate("import")}
									disabled={start.isPending}
								>
									{!button.again && <ScanIcon />}
									{button.label}
								</Button>
							)}
						</div>
					</div>
					{mode === "running" ? (
						<StepCards steps={steps} />
					) : (
						<>
							<StepsRow steps={steps} />
							<RunOneStep
								steps={steps}
								disabled={start.isPending}
								onRun={(kind) => start.mutate(kind)}
							/>
						</>
					)}
				</>
			)}

			<Problem error={start.error ?? cancel.error ?? error} />
			{vanished && !running && (
				<p role="status" className="text-sm text-warning">
					The work you started was cut off: the tracker's server restarted while
					it ran. Run it again.
				</p>
			)}
			{outcome && (
				<OutcomeLine
					projectId={projectId}
					outcome={outcome}
					needSourceType={summary.counts.needSourceType}
					notConfirmed={summary.counts.notConfirmed}
				/>
			)}
		</section>
	);
}

/** The panel before there is any media folder: adding the first one. */
export function FirstFolder({ projectId }: { projectId: string }) {
	return (
		<div className="space-y-5">
			<div className="max-w-2xl space-y-1.5">
				<h2 id="scan" className="text-2xl text-text-primary">
					Add your first media folder
				</h2>
				<p className="text-[15px] leading-normal text-text-primary/80">
					Choose the folder that holds this project's files; you can add more
					later. Files stay where they are: the tracker records them, it does
					not move them.
				</p>
			</div>
			<AddFolder projectId={projectId} taken={[]} />
			<p className="text-sm text-text-secondary">
				Once a folder is here, Scan folders finds the files in it, reads them
				and suggests a source type for each. You can also copy or download new
				files into it.
			</p>
		</div>
	);
}

const NUM_LOOK: Record<StepView["state"], string> = {
	idle: "bg-border text-text-primary/80",
	waiting: "bg-border text-text-primary/80",
	active: "bg-accent text-white",
	done: "bg-success text-white",
};

/** The three steps when nothing runs: one quiet line, the button above it. */
export function StepsRow({ steps }: { steps: StepView[] }) {
	return (
		<ol
			aria-label="Steps of a scan"
			className="flex flex-wrap gap-x-7 gap-y-2 border-t border-border pt-4"
		>
			{steps.map((s) => (
				<li
					key={s.kind}
					className="flex items-center gap-2 text-[13px] min-w-0"
				>
					<span
						className={`size-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${NUM_LOOK[s.state]}`}
					>
						{s.n}
					</span>
					<span className="font-semibold text-text-primary">{s.title}</span>
					<span className="text-text-secondary">{s.status}</span>
				</li>
			))}
		</ol>
	);
}

/** Each step alone, folded away: the everyday action is the whole scan. */
export function RunOneStep({
	steps,
	disabled,
	onRun,
}: {
	steps: StepView[];
	disabled: boolean;
	onRun: (kind: StepKind) => void;
}) {
	return (
		<details className="group">
			<summary className="cursor-pointer text-[13px] font-semibold text-accent hover:text-accent-hover list-none inline-flex items-center gap-1.5">
				<FoldMark />
				Run one step
			</summary>
			<ul className="mt-3 space-y-2.5 pl-5">
				{steps.map((s) => (
					<li key={s.kind} className="text-[13px] leading-snug">
						<button
							type="button"
							onClick={() => onRun(s.kind)}
							disabled={disabled}
							className="link font-semibold"
						>
							Run step {s.n} only: {s.title}
						</button>
						<span className="block text-text-secondary">{s.body}</span>
					</li>
				))}
			</ul>
		</details>
	);
}

const STEP_LOOK: Record<StepView["state"], string> = {
	idle: "border border-border bg-app-bg/60 p-4",
	waiting: "border border-border bg-app-bg/60 p-4",
	active: "border-2 border-accent bg-accent/5 p-[15px]",
	done: "border border-success/35 bg-success/6 p-4",
};

/** The three steps while work runs: each in full, with its progress. */
export function StepCards({ steps }: { steps: StepView[] }) {
	return (
		<ol aria-label="Steps of a scan" className="flex flex-wrap gap-2.5">
			{steps.map((s) => (
				<Step key={s.kind} step={s} />
			))}
		</ol>
	);
}

function Step({ step }: { step: StepView }) {
	return (
		<li
			className={`flex-1 basis-0 min-w-48 rounded-xl flex flex-col gap-2.5 ${STEP_LOOK[step.state]}`}
		>
			<div className="flex items-center gap-2.5">
				<span
					className={`size-7 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 ${NUM_LOOK[step.state]}`}
				>
					{step.n}
				</span>
				<span className="font-bold text-[15px] text-text-primary">
					{step.title}
				</span>
			</div>
			<span className="text-[13px] leading-snug text-text-secondary">
				{step.body}
			</span>
			<div
				className="h-1.5 rounded-full bg-border overflow-hidden"
				role="progressbar"
				aria-label={`Step ${step.n}, ${step.title}`}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={step.pct ?? undefined}
			>
				<div
					className={`h-full rounded-full transition-all ${step.state === "done" ? "bg-success" : "bg-accent"} ${step.pct === null ? "animate-pulse" : ""}`}
					style={{ width: `${step.pct ?? 35}%` }}
				/>
			</div>
			<span className="text-[13px] font-semibold text-text-primary/80">
				{step.status}
			</span>
			{step.file && (
				<span
					className="text-xs font-mono text-text-secondary truncate"
					title={step.file}
				>
					{step.file}
				</span>
			)}
		</li>
	);
}

function OutcomeLine({
	projectId,
	outcome,
	needSourceType,
	notConfirmed,
}: {
	projectId: string;
	outcome: NonNullable<ReturnType<typeof jobOutcome>>;
	needSourceType: number;
	notConfirmed: number;
}) {
	if (outcome.tone === "failed") return <Problem error={outcome.text} />;
	if (outcome.tone === "stopped")
		return (
			<p
				role="status"
				className="text-sm text-text-primary bg-info-bg rounded-lg px-4 py-3"
			>
				{outcome.text}
			</p>
		);
	return (
		<div
			role="status"
			className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4.5 py-3.5 rounded-lg bg-success/6 border border-success/35 text-[15px]"
		>
			<svg
				width="20"
				height="20"
				viewBox="0 0 20 20"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				aria-hidden="true"
				className="text-success shrink-0"
			>
				<circle cx="10" cy="10" r="8" />
				<path d="M6.5 10.5l2.5 2.5 4.5-5" />
			</svg>
			<span className="font-semibold text-text-primary">{outcome.text}</span>
			{needSourceType > 0 && (
				<>
					<span className="text-text-primary">
						{needSourceType} {needSourceType === 1 ? "needs" : "need"} a source
						type.
					</span>
					<Link
						to={`/catalog/${projectId}/assets?class=unknown`}
						className="link font-semibold"
					>
						Review {needSourceType === 1 ? "it" : "them"}
					</Link>
				</>
			)}
			{notConfirmed > 0 && (
				<>
					<span className="text-text-primary">
						{notConfirmed} {notConfirmed === 1 ? "is" : "are"} not confirmed
						yet.
					</span>
					<Link
						to={`/catalog/${projectId}/assets?unconfirmed=1`}
						className="link font-semibold"
					>
						Confirm {notConfirmed === 1 ? "it" : "them"}
					</Link>
				</>
			)}
		</div>
	);
}

/**
 * The newest runs, from the catalog, with any work cut off before it
 * finished first. Jobs live in the server's memory, so a restart ends them
 * without a word; the catalog still has the run it opened.
 */
export function RecentRuns({
	projectId,
	runs,
}: {
	projectId: string;
	runs: ProjectSummary["runs"];
}) {
	const qc = useQueryClient();
	const unfinished = useQuery({
		queryKey: unfinishedKey(projectId),
		queryFn: () => media.unfinishedRuns(projectId),
	});
	const jobs = useJobs(projectId);
	const working = jobs.data?.jobs.some((j) => j.state === "running") ?? false;
	const again = useMutation({
		mutationFn: (kind: StepKind) => media.start(projectId, kind),
		onSuccess: () => qc.invalidateQueries({ queryKey: jobsKey(projectId) }),
	});
	const cutOff: UnfinishedRun[] = working ? [] : (unfinished.data?.runs ?? []);
	return (
		<InfoPanel className="p-5.5 space-y-3">
			<h2 id="runs" className="text-lg text-text-primary">
				Recent runs
			</h2>
			{cutOff.length === 0 && runs.length === 0 ? (
				<p className="text-sm text-text-secondary">Nothing has run yet.</p>
			) : (
				<ol className="space-y-3">
					{cutOff.map((r) => (
						<li key={`cut-${r.id}`} className="text-sm">
							<span className="block font-semibold text-warning">
								{RUN_KIND[r.kind] ?? r.kind} · did not finish
							</span>
							<span className="block text-[13px] text-text-primary/80">
								Started {whenShort(r.startedAt)} · cut off when the server
								stopped
								{RESUMES.has(r.kind) ? (
									<>
										{" · "}
										<button
											type="button"
											className="link text-[13px] font-semibold"
											disabled={again.isPending}
											onClick={() => again.mutate(r.kind as StepKind)}
										>
											Run again
										</button>
									</>
								) : (
									" · do it again"
								)}
							</span>
						</li>
					))}
					{runs.map((item, i) => {
						const line = workLine(item);
						return (
							<li key={i} className="text-sm">
								<span
									className={`block font-semibold ${line.failed ? "text-warning" : "text-text-primary"}`}
								>
									{line.title}
								</span>
								<span className="block text-[13px] text-text-primary/80">
									{[whenShort(item.at), line.detail]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</li>
						);
					})}
				</ol>
			)}
			{cutOff.length > 0 && (
				<p className="text-xs text-text-secondary">
					Run again picks up where it stopped; what it finished is kept. If
					another window is still running it, the note goes once it ends.
				</p>
			)}
			<Problem error={again.error} />
		</InfoPanel>
	);
}
