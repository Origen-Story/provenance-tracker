// Test coverage, reported and never enforced (`npm run test:coverage`).
//
// vitest writes its report outside the checkout, since the repo guard fails a
// run that changes it (scripts/test.mjs), and `summaryMarkdown` turns the
// report into a short table per area of the code for a CI job summary.

import { tmpdir } from "node:os";
import path from "node:path";

/** Where `npm run test:coverage` writes its report. */
export const COVERAGE_DIRECTORY = path.join(
	tmpdir(),
	"provenancetracker-coverage",
);

/** The report vitest writes there (istanbul's json-summary). */
export const SUMMARY_FILE = "coverage-summary.json";

/** Areas of the code, by folder, in the order the table lists them. */
export const AREAS: ReadonlyArray<readonly [label: string, folder: string]> = [
	["core", "packages/core/src/"],
	["core-node", "packages/core-node/src/"],
	["server", "src/server/"],
	["client", "src/client/"],
	["public viewer", "public-viewer/src/"],
	["scripts", "scripts/"],
];

const METRICS = ["lines", "statements", "functions", "branches"] as const;
type Metric = (typeof METRICS)[number];
type Count = { total: number; covered: number };
type FileSummary = Record<Metric, Count>;

function percent({ total, covered }: Count): string {
	return total === 0 ? "n/a" : `${((covered / total) * 100).toFixed(1)}%`;
}

/**
 * A Markdown table of the coverage report: one row per area of the code and
 * a total. `summary` is istanbul's json-summary, keyed by absolute path (and
 * "total"); `root` is the checkout the paths are under.
 */
export function summaryMarkdown(
	summary: Record<string, FileSummary>,
	root: string,
): string {
	const rows = new Map<string, Record<Metric, Count>>();
	const blank = () =>
		Object.fromEntries(
			METRICS.map((m) => [m, { total: 0, covered: 0 }]),
		) as Record<Metric, Count>;
	for (const [label] of AREAS) rows.set(label, blank());
	for (const [file, counts] of Object.entries(summary)) {
		if (file === "total") continue;
		const relative = path.relative(root, file).replaceAll("\\", "/");
		const area = AREAS.find(([, folder]) => relative.startsWith(folder));
		if (!area) continue;
		const row = rows.get(area[0])!;
		for (const m of METRICS) {
			row[m].total += counts[m].total;
			row[m].covered += counts[m].covered;
		}
	}
	const lines = [
		"| Area | Lines | Statements | Functions | Branches |",
		"| --- | ---: | ---: | ---: | ---: |",
	];
	for (const [label, row] of rows)
		lines.push(
			`| ${label} | ${METRICS.map((m) => percent(row[m])).join(" | ")} |`,
		);
	const total = summary.total;
	if (total)
		lines.push(
			`| **total** | ${METRICS.map((m) => `**${percent(total[m])}**`).join(" | ")} |`,
		);
	return lines.join("\n");
}
