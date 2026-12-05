// What happened in a project lately, for its home page: the runs (scans,
// reads, classifying, timeline imports, signing) and the edits people made,
// newest first. Reads only.
//
// A person's edits are grouped: the same field, by the same person, in the
// same minute, is one line ("Source type set on 8 assets"), however many
// rows it touched. A tool's changes are not listed one by one; the run that
// made them is.

import type { DatabaseSync } from "node:sqlite";

export type WorkItem =
	| {
			type: "run";
			at: string;
			/** scan, extract, classify, timeline, sign, create, migrate, upgrade... */
			kind: string;
			outcome: string | null;
			/** The counts the run recorded that a person reads (RUN_NUMBERS). */
			numbers: Record<string, number>;
			/** The asset a signing run signed. */
			asset?: { id: number; title: string };
	  }
	| {
			type: "edit";
			at: string;
			actor: string;
			table: string;
			field: string;
			/** How many rows the edit changed. */
			rows: number;
	  };

// The numbers worth a line, by run kind, read from the run's summary.
const RUN_NUMBERS: Record<string, Array<[string, (s: Summary) => unknown]>> = {
	scan: [
		["newAssets", (s) => s.counts?.newAssets],
		["newVersions", (s) => s.counts?.newVersions],
		["gone", (s) => s.counts?.gone],
	],
	extract: [["contents", (s) => s.contents]],
	classify: [["changed", (s) => s.changed]],
	timeline: [
		["clips", (s) => s.clips],
		["matched", (s) => s.matched],
	],
	sign: [["version", (s) => s.version]],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a run's summary is JSON its run kind wrote; each reader above picks what it knows
type Summary = Record<string, any>;

function numbersOf(kind: string, summary: Summary): Record<string, number> {
	const out: Record<string, number> = {};
	for (const [name, read] of RUN_NUMBERS[kind] ?? []) {
		const v = read(summary);
		if (typeof v === "number" && Number.isFinite(v)) out[name] = v;
	}
	return out;
}

function parse(json: string): Summary {
	try {
		const v = JSON.parse(json);
		return v && typeof v === "object" ? v : {};
	} catch {
		return {};
	}
}

type RunItem = Extract<WorkItem, { type: "run" }>;

/** The newest finished runs, newest first. */
export function recentRuns(db: DatabaseSync, limit = 6): RunItem[] {
	const runs = db
		.prepare(
			`SELECT kind, finished_at AS at, outcome, summary FROM runs
			 WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, id DESC LIMIT ?`,
		)
		.all(limit) as Array<{
		kind: string;
		at: string;
		outcome: string | null;
		summary: string;
	}>;
	const title = db.prepare(
		"SELECT public_title, title FROM assets WHERE id = ?",
	);
	return runs.map((r) => {
		const summary = parse(r.summary);
		const item: RunItem = {
			type: "run",
			at: r.at,
			kind: r.kind,
			outcome: r.outcome,
			numbers: numbersOf(r.kind, summary),
		};
		if (r.kind === "sign" && Number.isInteger(summary.asset)) {
			const a = title.get(summary.asset) as
				{ public_title: string; title: string } | undefined;
			item.asset = {
				id: summary.asset,
				title: a?.public_title || a?.title || `Asset ${summary.asset}`,
			};
		}
		return item;
	});
}

export function recentWork(db: DatabaseSync, limit = 6): WorkItem[] {
	const items: WorkItem[] = recentRuns(db, limit);
	const edits = db
		.prepare(
			`SELECT max(at) AS at, actor, table_name AS "table", field,
			        count(DISTINCT row_key) AS "rows"
			 FROM history WHERE actor_kind = 'person'
			 GROUP BY actor, table_name, field, substr(at, 1, 16)
			 ORDER BY max(at) DESC, max(id) DESC LIMIT ?`,
		)
		.all(limit) as Array<{
		at: string;
		actor: string;
		table: string;
		field: string;
		rows: number;
	}>;
	for (const e of edits) items.push({ type: "edit", ...e });
	return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/**
 * How many signed copies the project has, and the newest. Revisions of one
 * film share its public title (start-from copies it, D50), so the newest is
 * also named by its own file: the signed copy's name where a scan still sees
 * it, else the name of the edit it was signed from.
 */
export function signedCopies(db: DatabaseSync): {
	count: number;
	newest: {
		assetId: number;
		title: string;
		version: number;
		/** The signed copy's own file name, or null when no scan sees it now. */
		fileName: string | null;
		/** The edit's own file name (never a signed copy), or null. */
		editFileName: string | null;
	} | null;
} {
	const { n } = db.prepare("SELECT count(*) AS n FROM signatures").get() as {
		n: number;
	};
	const newest = db
		.prepare(
			`SELECT s.asset_id AS assetId, s.version, s.signed_sha256, a.public_title, a.title
			 FROM signatures s JOIN assets a ON a.id = s.asset_id
			 ORDER BY s.id DESC LIMIT 1`,
		)
		.get() as
		| {
				assetId: number;
				version: number;
				signed_sha256: string;
				public_title: string;
				title: string;
		  }
		| undefined;
	if (!newest) return { count: n, newest: null };
	const base = (path: string | undefined) =>
		path ? path.split("/").pop()! : null;
	const signedPath = db
		.prepare(
			`SELECT path FROM locations
			 WHERE content_sha256 = ? AND gone_run_id IS NULL
			 ORDER BY last_seen_run_id DESC, path LIMIT 1`,
		)
		.get(newest.signed_sha256) as { path: string } | undefined;
	const editPath = db
		.prepare(
			`SELECT l.path FROM contents c
			 JOIN locations l ON l.content_sha256 = c.sha256 AND l.gone_run_id IS NULL
			 WHERE c.asset_id = ?
			   AND NOT EXISTS (SELECT 1 FROM signatures s WHERE s.signed_sha256 = c.sha256)
			 ORDER BY c.created_at DESC, c.rowid DESC, l.path LIMIT 1`,
		)
		.get(newest.assetId) as { path: string } | undefined;
	return {
		count: n,
		newest: {
			assetId: newest.assetId,
			title: newest.public_title || newest.title || `Asset ${newest.assetId}`,
			version: newest.version,
			fileName: base(signedPath?.path),
			editFileName: base(editPath?.path),
		},
	};
}
