import { describe, it, expect } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { createRow, editRow, type Actor } from "../../src/catalog/edit.ts";
import { editAsset, type PersonEdit } from "../../src/catalog/edits.ts";
import { compositionClass } from "../../src/catalog/composition.ts";
import { assetRecord, listAssets } from "../../src/catalog/read.ts";
import { finishRun, startRun } from "../../src/catalog/runs.ts";
import { PERSON, TEST_TOOL, sha } from "../helpers/catalog.ts";
import { catalogsForTests } from "../helpers/catalog-tests.ts";

const { sample } = catalogsForTests();
const FILM = 4; // the sample's finished film; its current bytes are sha("d")
const AT = "2026-12-02T12:00:00.000Z";
const ME: PersonEdit = {
	actor: PERSON.actor as Actor,
	tool: TEST_TOOL,
	now: AT,
};
const row = (db: DatabaseSync) =>
	db.prepare("SELECT * FROM assets WHERE id = ?").get(FILM) as Record<
		string,
		unknown
	>;

/** Import a newer timeline of the film whose cut plays these positions. */
function cutOf(db: DatabaseSync, ...positions: string[][]) {
	const run = startRun(db, { kind: "timeline", tool: TEST_TOOL, now: AT });
	createRow(
		db,
		"timelines",
		{
			content_sha256: sha("d"),
			format: "xmeml",
			file_name: "film.xml",
			file_sha256: sha("9"),
			sequence_name: "Film v2",
			timebase: 25,
			fps: 25,
			duration_frames: 2500,
			breakdown: JSON.stringify({
				composition: {
					picture: {
						intervals: positions.map((p, i) => ({
							startSeconds: i,
							endSeconds: i + 1,
							positions: p,
						})),
					},
				},
			}),
			imported_at: AT,
		},
		{
			actor: { kind: "tool", name: "provenancetracker 0.3.0", runId: run },
			now: AT,
		},
	);
	finishRun(db, run, { outcome: "ok", now: AT });
}

const originOfFilm = (db: DatabaseSync) => ({
	listed: listAssets(db, { outputs: true }).assets[0].origin,
	record: assetRecord(db, FILM)?.origin,
});

describe("a finished edit's origin (D88)", () => {
	it("comes from its cut when the tracker calls it a plain composite", () => {
		const db = sample();
		const tool = {
			actor: { kind: "tool" as const, name: "provenancetracker 0.3.0" },
			now: AT,
		};
		editRow(db, "assets", FILM, { origin_class: "composite" }, tool);

		// Footage and a title card: no generative AI anywhere in it.
		cutOf(db, ["captured"], ["captured", "digital"]);
		expect(compositionClass(db, sha("d"))).toBe("composite");
		expect(originOfFilm(db)).toEqual({ listed: "digital", record: "digital" });

		// A shot of unknown origin: nothing can say there is no AI in it.
		cutOf(db, ["captured"], ["unknown"]);
		expect(compositionClass(db, sha("d"))).toBe("composite");
		expect(originOfFilm(db)).toEqual({ listed: "unknown", record: "unknown" });

		// A generated shot makes it human and generative-AI work.
		cutOf(db, ["captured"], ["synthetic"]);
		expect(compositionClass(db, sha("d"))).toBe("compositeSynthetic");
	});

	it("keeps the position of the cut when a person confirms the tracker's composite (D92)", () => {
		const db = sample();
		editRow(
			db,
			"assets",
			FILM,
			{
				origin_class: "composite",
				origin_class_source: "timeline_composition",
			},
			{
				actor: { kind: "tool" as const, name: "provenancetracker 0.3.0" },
				now: AT,
			},
		);
		cutOf(db, ["captured"], ["captured", "digital"]);
		expect(originOfFilm(db)).toEqual({ listed: "digital", record: "digital" });
		// "I have checked the origin": the proposal is confirmed, not replaced.
		editAsset(db, FILM, { origin_class_confirmed: true }, ME);
		expect(row(db).origin_class_source).toBe("timeline_composition");
		expect(originOfFilm(db)).toEqual({ listed: "digital", record: "digital" });
	});

	it("follows its class when a person chose it from the list, and for any other class", () => {
		const db = sample();
		cutOf(db, ["captured"], ["digital"]);
		// The sample film is an edit with generative AI: its class says so.
		expect(originOfFilm(db)).toEqual({ listed: "hybrid", record: "hybrid" });
		// A person's "composite" is IPTC's: it may or may not hold generative AI.
		editAsset(db, FILM, { origin_class: "composite" }, ME);
		expect(row(db)).toMatchObject({
			origin_class_source: "user",
			origin_class_confirmed: 1,
		});
		expect(originOfFilm(db)).toEqual({ listed: "unknown", record: "unknown" });
		// So is one a person chose and has not ticked as checked.
		editAsset(db, FILM, { origin_class_confirmed: false }, ME);
		expect(originOfFilm(db)).toEqual({ listed: "unknown", record: "unknown" });
	});

	it("is a source asset's class position, moved to Hybrid when an AI wrote its instructions", () => {
		const db = sample();
		const origin = (id: number) =>
			listAssets(db).assets.find((a) => a.id === id)?.origin;
		expect(origin(1)).toBe("captured");
		expect(origin(3)).toBe("synthetic");
		editRow(
			db,
			"assets",
			3,
			{ origin_class: "algorithmicMedia", ai_assisted: true },
			PERSON,
		);
		expect(origin(3)).toBe("hybrid");
		expect(assetRecord(db, 3)?.origin).toBe("hybrid");
	});

	it("filters and counts a finished edit in listAssets by the origin its cut gives it", () => {
		const db = sample();
		editRow(
			db,
			"assets",
			FILM,
			{
				origin_class: "composite",
				origin_class_source: "timeline_composition",
			},
			{
				actor: { kind: "tool" as const, name: "provenancetracker 0.3.0" },
				now: AT,
			},
		);
		cutOf(db, ["captured"], ["captured", "digital"]);

		const digital = listAssets(db, { outputs: true, position: "digital" });
		expect(digital.assets.map((a) => a.id)).toEqual([FILM]);
		expect(digital.total).toBe(1);
		expect(digital.byPosition.digital).toBe(1);
		expect(digital.byPosition.unknown).toBe(0);

		const unknown = listAssets(db, { outputs: true, position: "unknown" });
		expect(unknown.assets).toEqual([]);
		expect(unknown.total).toBe(0);

		// Once a person chooses "composite" from the list, it is Unknown again.
		editAsset(db, FILM, { origin_class: "composite" }, ME);
		const afterUser = listAssets(db, { outputs: true, position: "unknown" });
		expect(afterUser.assets.map((a) => a.id)).toEqual([FILM]);
		expect(afterUser.byPosition.unknown).toBe(1);
		expect(afterUser.byPosition.digital).toBe(0);
	});
});
