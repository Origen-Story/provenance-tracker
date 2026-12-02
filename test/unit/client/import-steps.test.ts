import { describe, expect, it } from "vitest";
import type { Job } from "../../../src/client/catalog/api.ts";
import {
	importSteps,
	jobOutcome,
} from "../../../src/client/catalog/media/import-steps.ts";
import {
	lastPart,
	nameFor,
} from "../../../src/client/catalog/media/folder-name.ts";

const NOW = new Date("2026-12-02T12:00:00.000Z");

const job = (over: Partial<Job>): Job => ({
	id: "j1",
	projectId: "p1",
	kind: "import",
	state: "done",
	startedAt: "2026-12-02T10:00:00.000Z",
	finishedAt: "2026-12-02T10:05:00.000Z",
	progress: null,
	result: null,
	error: null,
	...over,
});

const IMPORTED = {
	scan: { counts: { files: 13, newAssets: 12, newVersions: 1, gone: 0 } },
	extract: { contents: 13, written: 20 },
	classify: { examined: 13, changed: 10 },
	cancelled: false,
};

describe("importSteps", () => {
	it("says when each step last ran when nothing has run since the server started", () => {
		const steps = importSteps(
			[],
			[
				{ kind: "scan", finishedAt: "2026-12-01T12:00:00.000Z", outcome: "ok" },
				{
					kind: "extract",
					finishedAt: "2026-12-01T12:01:00.000Z",
					outcome: "failed",
				},
			],
			NOW,
		);
		expect(steps.map((s) => [s.state, s.status])).toEqual([
			["idle", "Last run yesterday"],
			["idle", "Last run yesterday did not finish"],
			["idle", "Not run yet"],
		]);
	});

	it("marks the steps before the running one done and the ones after it waiting", () => {
		const steps = importSteps(
			[
				job({
					state: "running",
					finishedAt: null,
					progress: { step: "extract", done: 3, total: 12, file: "a/b.mov" },
				}),
			],
			[],
			NOW,
		);
		expect(steps.map((s) => [s.state, s.pct, s.status])).toEqual([
			["done", 100, "Done"],
			["active", 25, "Working: 3 of 12"],
			["waiting", 0, "Waiting"],
		]);
		expect(steps[1].file).toBe("a/b.mov");
	});

	it("shows one step alone as working, and leaves the others as they were", () => {
		const steps = importSteps(
			[job({ kind: "classify", state: "running", finishedAt: null })],
			[{ kind: "scan", finishedAt: "2026-12-02T09:00:00.000Z", outcome: "ok" }],
			NOW,
		);
		expect(steps.map((s) => s.state)).toEqual(["idle", "idle", "active"]);
		expect(steps[2].pct).toBeNull();
	});

	it("gives each step what it found once an import has finished", () => {
		const steps = importSteps([job({ result: IMPORTED })], [], NOW);
		expect(steps.map((s) => s.status)).toEqual([
			"13 files looked at: 12 new, 1 changed",
			"13 files read",
			"10 suggestions across 13 assets",
		]);
		expect(steps.every((s) => s.state === "done")).toBe(true);
	});
});

describe("jobOutcome", () => {
	it("says what an import found", () => {
		expect(jobOutcome(job({ result: IMPORTED }))).toEqual({
			tone: "done",
			text: "Import finished. 12 new files, 1 changed.",
			newFiles: 12,
		});
	});

	it("says where a download went", () => {
		expect(
			jobOutcome(
				job({
					kind: "download",
					result: {
						placed: { root: "media", path: "photo.jpg", renamed: false },
						import: IMPORTED,
					},
				}),
			)?.text,
		).toBe("Downloaded to media / photo.jpg. 12 new files, 1 changed.");
	});

	it("says a failure in the server's words, and that stopped work keeps what it finished", () => {
		expect(jobOutcome(job({ state: "failed", error: "disk full" }))).toEqual({
			tone: "failed",
			text: "Import failed: disk full",
		});
		expect(jobOutcome(job({ state: "cancelled" }))?.tone).toBe("stopped");
		expect(
			jobOutcome(job({ result: { ...IMPORTED, cancelled: true } }))?.tone,
		).toBe("stopped");
	});

	it("says nothing while work runs, or for work this page does not show", () => {
		expect(jobOutcome(job({ state: "running" }))).toBeNull();
		expect(jobOutcome(job({ kind: "sign" }))).toBeNull();
		expect(jobOutcome(undefined)).toBeNull();
	});
});

describe("nameFor", () => {
	it("names a folder after itself, on Windows or not", () => {
		expect(lastPart("D:\\Film\\footage\\")).toBe("footage");
		expect(lastPart("/Volumes/Card B/DCIM")).toBe("DCIM");
		expect(lastPart("E:\\")).toBe("");
		expect(nameFor("E:\\", [])).toBe("media");
	});

	it("never repeats a name the project has, whatever the case", () => {
		expect(nameFor("D:\\a\\Footage", ["footage", "Footage 2"])).toBe(
			"Footage 3",
		);
	});
});
