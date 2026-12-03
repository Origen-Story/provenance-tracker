import { describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	COVERAGE_DIRECTORY,
	summaryMarkdown,
} from "../../../scripts/lib/coverage.ts";

const ROOT = path.resolve("/checkout");
const counts = (total: number, covered: number) => ({
	lines: { total, covered },
	statements: { total, covered },
	functions: { total, covered },
	branches: { total, covered },
});

describe("the coverage summary", () => {
	it("is written outside the checkout, where the repo guard allows it", () => {
		expect(COVERAGE_DIRECTORY.startsWith(tmpdir())).toBe(true);
	});

	it("adds up each area's files and gives the total last", () => {
		const table = summaryMarkdown(
			{
				total: counts(40, 30),
				[path.join(ROOT, "packages/core/src/a.ts")]: counts(10, 10),
				[path.join(ROOT, "packages/core/src/b/c.js")]: counts(10, 0),
				[path.join(ROOT, "src/server/routes.js")]: counts(20, 20),
			},
			ROOT,
		);
		const rows = table.split("\n");
		expect(rows[2]).toBe("| core | 50.0% | 50.0% | 50.0% | 50.0% |");
		expect(rows).toContain(
			"| core-node | n/a | n/a | n/a | n/a |", // no files: not 0%
		);
		expect(rows).toContain("| server | 100.0% | 100.0% | 100.0% | 100.0% |");
		expect(rows.at(-1)).toBe(
			"| **total** | **75.0%** | **75.0%** | **75.0%** | **75.0%** |",
		);
	});

	it("does not file core-node under core", () => {
		const table = summaryMarkdown(
			{ [path.join(ROOT, "packages/core-node/src/x.ts")]: counts(4, 1) },
			ROOT,
		);
		expect(table).toContain("| core | n/a |");
		expect(table).toContain("| core-node | 25.0% |");
	});
});
