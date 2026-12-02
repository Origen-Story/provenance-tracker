import { describe, expect, it } from "vitest";
import {
	whenShort,
	workLine,
} from "../../../src/client/catalog/recent-words.ts";

const AT = "2026-12-02T10:42:00.000Z";

describe("workLine", () => {
	it("says what a run found", () => {
		expect(
			workLine({
				type: "run",
				at: AT,
				kind: "scan",
				outcome: "ok",
				numbers: { newAssets: 12, newVersions: 0, gone: 1 },
			}),
		).toEqual({
			title: "Scan finished",
			detail: "12 new files, 1 gone",
			failed: false,
		});
		expect(
			workLine({
				type: "run",
				at: AT,
				kind: "scan",
				outcome: "ok",
				numbers: { newAssets: 0, newVersions: 0, gone: 0 },
			}).detail,
		).toBe("nothing new");
		expect(
			workLine({
				type: "run",
				at: AT,
				kind: "extract",
				outcome: "ok",
				numbers: { contents: 1 },
			}).detail,
		).toBe("1 file read");
	});

	it("names what was signed and its version", () => {
		expect(
			workLine({
				type: "run",
				at: AT,
				kind: "sign",
				outcome: "ok",
				numbers: { version: 3 },
				asset: { id: 4, title: "Rough cut 2" },
			}).title,
		).toBe("Rough cut 2 signed as v3");
	});

	it("says a run did not finish, and marks it", () => {
		expect(
			workLine({
				type: "run",
				at: AT,
				kind: "extract",
				outcome: "failed",
				numbers: {},
			}),
		).toEqual({
			title: "Files read",
			detail: "Did not finish: it failed",
			failed: true,
		});
	});

	it("puts a person's edits in the pages' words, with who made them", () => {
		expect(
			workLine({
				type: "edit",
				at: AT,
				actor: "Alex Rivera",
				table: "assets",
				field: "origin_class",
				rows: 8,
			}),
		).toEqual({
			title: "Source type set on 8 assets",
			detail: "by Alex Rivera",
			failed: false,
		});
		expect(
			workLine({
				type: "edit",
				at: AT,
				actor: "A",
				table: "credits",
				field: "sort_order",
				rows: 1,
			}).title,
		).toBe("Sort order set on 1 credit");
	});
});

describe("whenShort", () => {
	it("says today with the time, yesterday, or the date", () => {
		const now = new Date(2026, 11, 2, 18, 0);
		expect(whenShort(new Date(2026, 11, 2, 10, 42).toISOString(), now)).toMatch(
			/^today /,
		);
		expect(whenShort(new Date(2026, 11, 1, 23, 0).toISOString(), now)).toBe(
			"yesterday",
		);
		expect(
			whenShort(new Date(2026, 10, 20, 9, 0).toISOString(), now),
		).not.toMatch(/today|yesterday/);
	});
});
