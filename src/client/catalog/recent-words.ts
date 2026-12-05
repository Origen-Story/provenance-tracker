// What Project home says about recent work (core catalog/recent.ts): one line
// for each run or group of edits, and a shorter line under it. Pure, so it is
// tested without a page.

import type { ProjectSummary, WorkItem } from "./api.ts";

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

const RUN_TITLE: Record<string, string> = {
	create: "Project made",
	migrate: "Moved from the old app",
	upgrade: "Catalog upgraded",
	scan: "Files found",
	extract: "Files read",
	classify: "Source types suggested",
	import: "Folders scanned",
	timeline: "Timeline imported",
	sign: "Signed",
};

// Fields people edit, in the words the pages use for them.
const FIELD_WORD: Record<string, string> = {
	origin_class: "Source type",
	origin_class_confirmed: "Source type confirmed",
	ai_assisted: "AI-written instructions",
	kind: "Kind",
	title: "Title",
	public_title: "Public title",
	description: "Description",
	caption: "Caption",
	notes: "Notes",
	removed_at: "Removed",
	file_url: "Published file address",
	page_url: "Published page address",
};

const TABLE_WORD: Record<string, [string, string]> = {
	assets: ["asset", "assets"],
	credits: ["credit", "credits"],
	generation: ["generation record", "generation records"],
	relationships: ["link", "links"],
	publications: ["publication", "publications"],
	roots: ["media folder", "media folders"],
};

function fieldWord(field: string): string {
	if (FIELD_WORD[field]) return FIELD_WORD[field];
	const words = field.replaceAll("_", " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

function runDetail(item: Extract<WorkItem, { type: "run" }>): string {
	const n = item.numbers;
	const parts: string[] = [];
	if (item.kind === "scan") {
		if (n.newAssets) parts.push(plural(n.newAssets, "new file"));
		if (n.newVersions) parts.push(plural(n.newVersions, "new version"));
		if (n.gone) parts.push(`${n.gone} gone`);
		if (!parts.length && "newAssets" in n) parts.push("nothing new");
	} else if (item.kind === "extract" && "contents" in n)
		parts.push(plural(n.contents, "file") + " read");
	else if (item.kind === "classify" && "changed" in n)
		parts.push(plural(n.changed, "asset") + " changed");
	else if (item.kind === "timeline" && "clips" in n) {
		parts.push(plural(n.clips, "clip"));
		if ("matched" in n) parts.push(`${n.matched} matched to sources`);
	}
	return parts.join(", ");
}

/** The line for one item, and what goes under it (without the time). */
export function workLine(item: WorkItem): {
	title: string;
	detail: string;
	failed: boolean;
} {
	if (item.type === "edit") {
		if (item.table === "meta")
			return {
				title: "Project settings changed",
				detail: `by ${item.actor}`,
				failed: false,
			};
		const [one, many] = TABLE_WORD[item.table] ?? ["record", "records"];
		return {
			title: `${fieldWord(item.field)} set on ${item.rows} ${item.rows === 1 ? one : many}`,
			detail: `by ${item.actor}`,
			failed: false,
		};
	}
	const failed = item.outcome !== null && item.outcome !== "ok";
	const title =
		item.kind === "sign" && item.asset
			? `${item.asset.title} signed${item.numbers.version ? ` as v${item.numbers.version}` : ""}`
			: (RUN_TITLE[item.kind] ??
				item.kind.charAt(0).toUpperCase() + item.kind.slice(1));
	const detail = failed
		? item.outcome === "cancelled"
			? "Stopped before it finished"
			: "Did not finish: it failed"
		: runDetail(item);
	return { title, detail, failed };
}

/** A time briefly: "today 10:42", "yesterday", or the date. */
export function whenShort(iso: string, now = new Date()): string {
	const t = new Date(iso);
	const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
	const days = Math.round((+day(now) - +day(t)) / 86_400_000);
	if (days === 0)
		return `today ${t.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
	if (days === 1) return "yesterday";
	return t.toLocaleDateString(undefined, { dateStyle: "medium" });
}

/**
 * The newest signed copy, named so one revision is told from another: its
 * own file name where a scan sees it, else the edit's file and the version,
 * else the title (revisions share their public title, D50).
 */
export function newestSignedLine(
	newest: ProjectSummary["signed"]["newest"],
): string {
	if (!newest) return "None signed yet";
	if (newest.fileName) return `Newest: ${newest.fileName}`;
	return `Newest: ${newest.editFileName ?? newest.title}, v${newest.version}`;
}
