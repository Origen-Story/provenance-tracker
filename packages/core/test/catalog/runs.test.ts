import { describe, it, expect } from "vitest";
import { finishRun, startRun, unfinishedRuns } from "../../src/catalog/runs.ts";
import { TEST_TOOL } from "../helpers/catalog.ts";
import { catalogsForTests } from "../helpers/catalog-tests.ts";

const { catalog } = catalogsForTests();

describe("unfinishedRuns", () => {
	it("lists runs that never finished, until a later run of the kind does", () => {
		const db = catalog();
		const run = (kind: string, now: string) =>
			startRun(db, { kind, tool: TEST_TOOL, now });
		const finish = (id: number, now: string) =>
			finishRun(db, id, { outcome: "ok", now });

		const scanned = run("scan", "2026-12-02T10:30:00.000Z");
		finish(scanned, "2026-12-02T10:31:00.000Z");
		const lostRead = run("extract", "2026-12-02T10:36:52.000Z");
		const lostSign = run("sign", "2026-12-02T10:38:00.000Z");
		const secondLostRead = run("extract", "2026-12-02T10:41:18.000Z");
		// Started after this server did: the server's own job is running it.
		const classifying = run("classify", "2026-12-02T11:00:00.000Z");

		const before = "2026-12-02T10:45:00.000Z";
		expect(unfinishedRuns(db, { before })).toEqual([
			{
				id: secondLostRead,
				kind: "extract",
				startedAt: "2026-12-02T10:41:18.000Z",
			},
			{ id: lostSign, kind: "sign", startedAt: "2026-12-02T10:38:00.000Z" },
			{ id: lostRead, kind: "extract", startedAt: "2026-12-02T10:36:52.000Z" },
		]);

		// Reading the files again, to the end, settles both lost reads.
		const again = run("extract", "2026-12-02T10:50:00.000Z");
		finish(again, "2026-12-02T10:52:00.000Z");
		expect(unfinishedRuns(db, { before: "2026-12-02T11:30:00.000Z" })).toEqual([
			{
				id: classifying,
				kind: "classify",
				startedAt: "2026-12-02T11:00:00.000Z",
			},
			{ id: lostSign, kind: "sign", startedAt: "2026-12-02T10:38:00.000Z" },
		]);
		// Nothing was closed on the way: an open run is only ever listed.
		const open = db
			.prepare("SELECT count(*) AS n FROM runs WHERE finished_at IS NULL")
			.get() as { n: number };
		expect(open.n).toBe(4);
	});

	it("lists nothing for a catalog whose runs all finished", () => {
		expect(unfinishedRuns(catalog(), { before: "9999-01-01" })).toEqual([]);
	});
});
