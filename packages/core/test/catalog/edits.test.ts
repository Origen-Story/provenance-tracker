import { describe, it, expect } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import { createRow, type Actor } from "../../src/catalog/edit.ts";
import { placeWriter } from "../../src/catalog/locations.ts";
import {
	addCredit,
	editAsset,
	editAssets,
	EditError,
	editCredit,
	editSettings,
	linkAssets,
	NotFoundError,
	removeCredit,
	setGeneration,
	setPublication,
	setRemoved,
	setThumbnail,
	thumbnailOf,
	unlink,
	type PersonEdit,
} from "../../src/catalog/edits.ts";
import { publicationOf } from "../../src/catalog/publications.ts";
import { finishRun, startRun } from "../../src/catalog/runs.ts";
import { PERSON, TEST_TOOL, sha } from "../helpers/catalog.ts";
import { catalogsForTests } from "../helpers/catalog-tests.ts";

const { catalog, sample } = catalogsForTests();
const AT = "2026-11-23T12:00:00.000Z";
const ME: PersonEdit = {
	actor: PERSON.actor as Actor,
	tool: TEST_TOOL,
	now: AT,
};

function withAsset(values: Record<string, unknown> = {}) {
	const db = catalog();
	const id = Number(
		createRow(
			db,
			"assets",
			{ kind: "produced", title: "Interview", ...values },
			PERSON,
		),
	);
	return { db, id };
}
const row = (
	db: DatabaseSync,
	table: string,
	id: number | string,
	key = "id",
) =>
	db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).get(id) as Record<
		string,
		unknown
	>;
const historyOf = (db: DatabaseSync, table: string, key: number | string) =>
	db
		.prepare(
			"SELECT actor_kind, actor, field, new_value, note FROM history WHERE table_name = ? AND row_key = ? ORDER BY id",
		)
		.all(table, String(key)) as Array<Record<string, unknown>>;

describe("editAsset", () => {
	it("changes a person's fields with history under their name and note", () => {
		const { db, id } = withAsset();
		expect(
			editAsset(
				db,
				id,
				{ title: "Street interview", caption: "Day one" },
				{ ...ME, note: "typo" },
			),
		).toEqual(["title", "caption"]);
		expect(row(db, "assets", id)).toMatchObject({
			title: "Street interview",
			title_folded: "street interview",
			caption: "Day one",
		});
		expect(historyOf(db, "assets", id).at(-1)).toMatchObject({
			actor_kind: "person",
			actor: "A. Maker",
			field: "caption",
			note: "typo",
		});
	});

	it("refuses fields a person does not set, unknown kinds and wrong types, in words", () => {
		const { db, id } = withAsset();
		expect(() =>
			editAsset(db, id, { signed_by: "creator", updated_at: "x" }, ME),
		).toThrow(
			new EditError(
				"An asset has no fields signed_by, updated_at that can be set",
			),
		);
		expect(() => editAsset(db, id, { kind: "video" }, ME)).toThrow(
			/kind must be one of unsorted, generated, archival, produced, sidecar/,
		);
		expect(() => editAsset(db, id, { title: 5 }, ME)).toThrow(EditError);
		expect(() => editAsset(db, 999, { title: "x" }, ME)).toThrow(NotFoundError);
	});

	it("makes a class set by hand the person's, confirmed unless they say not, and cleans the public title and note", () => {
		const { db, id } = withAsset();
		editAsset(
			db,
			id,
			{
				origin_class: "screenCapture",
				public_title: "  The\tinterview\n ",
				origin_class_note: `  ${"x".repeat(2100)}`,
			},
			ME,
		);
		expect(row(db, "assets", id)).toMatchObject({
			origin_class: "screenCapture",
			origin_class_source: "user",
			origin_class_confirmed: 1,
			public_title: "The interview",
		});
		expect(String(row(db, "assets", id).origin_class_note)).toHaveLength(2000);
		editAsset(
			db,
			id,
			{ origin_class: "digitalCapture", origin_class_confirmed: false },
			ME,
		);
		expect(row(db, "assets", id)).toMatchObject({
			origin_class: "digitalCapture",
			origin_class_confirmed: 0,
		});
		expect(() => editAsset(db, id, { origin_class: "photo" }, ME)).toThrow(
			/Unknown origin class/,
		);
		expect(() =>
			editAsset(db, id, { origin_ingredient_classes: ["photo"] }, ME),
		).toThrow(/list of origin classes/);
	});

	it('keeps "AI-assisted" only for digital work', () => {
		const { db, id } = withAsset({ origin_class: "digitalCreation" });
		editAsset(db, id, { ai_assisted: true }, ME);
		expect(row(db, "assets", id).ai_assisted).toBe(1);
		editAsset(db, id, { origin_class: "digitalCapture" }, ME);
		expect(row(db, "assets", id).ai_assisted).toBe(0);
		expect(() => editAsset(db, id, { ai_assisted: true }, ME)).toThrow(
			/applies only to digital work/,
		);
	});

	it("classifies the assets derived from it again, so an upscale follows its source", () => {
		const { db, id: source } = withAsset({
			kind: "generated",
			origin_class: "unknown",
		});
		const run = startRun(db, { kind: "scan", tool: TEST_TOOL, now: AT });
		const tool: Actor = { kind: "tool", name: "t", runId: run };
		const upscale = Number(
			createRow(db, "assets", { kind: "unsorted" }, { actor: tool, now: AT }),
		);
		createRow(
			db,
			"contents",
			{ sha256: sha("a"), size: 1, asset_id: upscale, first_run_id: run },
			{ actor: tool, now: AT },
		);
		db.prepare(
			"INSERT INTO observations (content_sha256, run_id, kind, extractor, extractor_version, status, data, observed_at) VALUES (?, ?, 'exif', 'exiftool', '13', 'ok', ?, ?)",
		).run(
			sha("a"),
			run,
			JSON.stringify({ Software: "Topaz Gigapixel 8.0" }),
			AT,
		);
		finishRun(db, run, { outcome: "ok", now: AT });

		linkAssets(
			db,
			{ parent_id: source, child_id: upscale, type: "derived_from" },
			ME,
		);
		// Its source's class is not known yet, so neither is the upscale's.
		expect(row(db, "assets", upscale)).toMatchObject({
			origin_class: "unknown",
			origin_class_source: "",
		});
		editAsset(db, source, { origin_class: "trainedAlgorithmicMedia" }, ME);
		expect(row(db, "assets", upscale)).toMatchObject({
			origin_class: "trainedAlgorithmicMedia",
			origin_class_source: "modifier_of_generated",
		});
		expect(
			db
				.prepare("SELECT count(*) AS n FROM runs WHERE kind = 'classify'")
				.get(),
		).toEqual({ n: 2 });
	});
});

describe("marking an asset a finished edit (D99)", () => {
	/** An asset as a scan makes it: its kind the tool's, not a person's. */
	function scanned(kind: string) {
		const db = catalog();
		const run = startRun(db, { kind: "scan", tool: TEST_TOOL, now: AT });
		const tool: Actor = { kind: "tool", name: "t", runId: run };
		const id = Number(
			createRow(db, "assets", { kind }, { actor: tool, now: AT }),
		);
		finishRun(db, run, { outcome: "ok", now: AT });
		return { db, id };
	}

	it("makes it produced, under the person's name, when a tool set its kind", () => {
		// The editor's own credentials can make classify call the export AI-generated.
		const { db, id } = scanned("generated");
		expect(editAsset(db, id, { is_output: true }, ME).sort()).toEqual([
			"is_output",
			"kind",
		]);
		expect(row(db, "assets", id)).toMatchObject({
			is_output: 1,
			kind: "produced",
		});
		expect(
			historyOf(db, "assets", id)
				.filter((h) => h.field === "kind")
				.at(-1),
		).toMatchObject({ actor_kind: "person", new_value: '"produced"' });
	});

	it("keeps a kind a person chose, before or in the same edit", () => {
		const before = scanned("unsorted");
		editAsset(before.db, before.id, { kind: "archival" }, ME);
		editAsset(before.db, before.id, { is_output: true }, ME);
		expect(row(before.db, "assets", before.id)).toMatchObject({
			is_output: 1,
			kind: "archival",
		});

		const now = scanned("unsorted");
		editAsset(now.db, now.id, { is_output: true, kind: "generated" }, ME);
		expect(row(now.db, "assets", now.id)).toMatchObject({
			is_output: 1,
			kind: "generated",
		});
	});

	it("changes no kind when it was a finished edit already, or stops being one", () => {
		const { db, id } = scanned("generated");
		db.prepare("UPDATE assets SET is_output = 1 WHERE id = ?").run(id);
		expect(editAsset(db, id, { is_output: true }, ME)).toEqual([]);
		expect(row(db, "assets", id).kind).toBe("generated");
		editAsset(db, id, { is_output: false }, ME);
		expect(row(db, "assets", id)).toMatchObject({
			is_output: 0,
			kind: "generated",
		});
	});
});

describe("setRemoved", () => {
	it("marks an asset removed and brings it back, never deleting it", () => {
		const { db, id } = withAsset();
		setRemoved(db, id, true, ME);
		expect(row(db, "assets", id).removed_at).toBe(AT);
		setRemoved(db, id, true, ME); // already: nothing written
		setRemoved(db, id, false, ME);
		expect(row(db, "assets", id).removed_at).toBeNull();
		expect(
			historyOf(db, "assets", id).filter((h) => h.field === "removed_at"),
		).toHaveLength(2);
	});
});

describe("credits", () => {
	it("adds, changes and removes a credit, the person adding it being who says so", () => {
		const { db, id } = withAsset();
		const c = addCredit(db, id, { role: "camera", name: "A. Camera" }, ME);
		const d = addCredit(db, id, { role: "sound", name: "B. Sound" }, ME);
		expect(row(db, "credits", c)).toMatchObject({
			role: "camera",
			name: "A. Camera",
			stated_by: "A. Maker",
			sort_order: 0,
		});
		expect(row(db, "credits", d).sort_order).toBe(1);
		expect(editCredit(db, id, c, { name: "A. Camerawoman" }, ME)).toEqual([
			"name",
		]);
		removeCredit(db, id, d, ME);
		expect(db.prepare("SELECT id FROM credits").all()).toEqual([{ id: c }]);
		expect(() => addCredit(db, id, { role: "camera" }, ME)).toThrow(
			/needs a name/,
		);
		expect(() =>
			addCredit(
				db,
				id,
				{ role: "x", name: "y", stated_by: "someone else" },
				ME,
			),
		).toThrow(/no field stated_by/);
		const other = Number(createRow(db, "assets", { kind: "produced" }, PERSON));
		expect(() => editCredit(db, other, c, { name: "x" }, ME)).toThrow(
			NotFoundError,
		);
	});

	it("keeps an identifier for who is credited, always with its scheme, with history (D75)", () => {
		const { db, id } = withAsset();
		const c = addCredit(
			db,
			id,
			{
				role: "composer",
				name: "A. Composer",
				identifier_scheme: " ORCID ",
				identifier: " 0000-0002-1825-0097 ",
			},
			ME,
		);
		expect(row(db, "credits", c)).toMatchObject({
			identifier_scheme: "orcid",
			identifier: "0000-0002-1825-0097",
		});
		// A scheme the pages do not suggest is taken too.
		expect(
			editCredit(
				db,
				id,
				c,
				{ identifier_scheme: "ipi", identifier: "00052210040" },
				ME,
			).sort(),
		).toEqual(["identifier", "identifier_scheme"]);
		expect(
			db
				.prepare(
					"SELECT field, new_value, actor FROM history WHERE table_name = 'credits' AND row_key = ? AND field LIKE 'identifier%' ORDER BY id",
				)
				.all(String(c)),
		).toEqual([
			{ field: "identifier_scheme", new_value: '"orcid"', actor: "A. Maker" },
			{
				field: "identifier",
				new_value: '"0000-0002-1825-0097"',
				actor: "A. Maker",
			},
			{ field: "identifier_scheme", new_value: '"ipi"', actor: "A. Maker" },
			{ field: "identifier", new_value: '"00052210040"', actor: "A. Maker" },
		]);
		// One without the other is refused, counting what the credit has.
		expect(() =>
			addCredit(db, id, { role: "x", name: "y", identifier: "Q42" }, ME),
		).toThrow(/An identifier needs its scheme/);
		expect(() =>
			addCredit(
				db,
				id,
				{ role: "x", name: "y", identifier_scheme: "wikidata" },
				ME,
			),
		).toThrow(/A scheme needs the identifier/);
		expect(() => editCredit(db, id, c, { identifier: "" }, ME)).toThrow(
			/A scheme needs the identifier/,
		);
		expect(() => editCredit(db, id, c, { identifier_scheme: "" }, ME)).toThrow(
			/An identifier needs its scheme/,
		);
		expect(() =>
			editCredit(db, id, c, { identifier: "two\nlines" }, ME),
		).toThrow(/on one line/);
		expect(() =>
			editCredit(db, id, c, { identifier: "x".repeat(501) }, ME),
		).toThrow(/up to 500 characters/);
		expect(() => editCredit(db, id, c, { identifier: 42 }, ME)).toThrow(
			/takes text/,
		);
		// The identifier alone can change, and both can be taken away together.
		expect(editCredit(db, id, c, { identifier: "00052210041" }, ME)).toEqual([
			"identifier",
		]);
		editCredit(db, id, c, { identifier: "", identifier_scheme: "" }, ME);
		expect(row(db, "credits", c)).toMatchObject({
			identifier_scheme: "",
			identifier: "",
		});
	});
});

describe("setGeneration", () => {
	it("makes an AI asset's generation details, then changes them", () => {
		const { db, id } = withAsset({ kind: "generated" });
		setGeneration(
			db,
			id,
			{ platform: "example", prompt: "a door", steps: 20 },
			ME,
		);
		expect(row(db, "generation", id, "asset_id")).toMatchObject({
			platform: "example",
			prompt: "a door",
			steps: 20,
		});
		expect(setGeneration(db, id, { prompt: "a wooden door" }, ME)).toEqual([
			"prompt",
		]);
		expect(() => setGeneration(db, id, { steps: "many" }, ME)).toThrow(
			EditError,
		);
		expect(() => setGeneration(db, id, { asset_id: 2 }, ME)).toThrow(
			/no field asset_id/,
		);
	});
});

describe("links", () => {
	it("links two assets once, refuses nonsense, and unlinks", () => {
		const { db, id: a } = withAsset();
		const b = Number(
			createRow(db, "assets", { kind: "produced", is_output: true }, PERSON),
		);
		const link = linkAssets(
			db,
			{ parent_id: a, child_id: b, type: "output_of", note: "used in the cut" },
			ME,
		);
		expect(
			linkAssets(db, { parent_id: a, child_id: b, type: "output_of" }, ME),
		).toBe(link);
		expect(row(db, "relationships", link)).toMatchObject({
			parent_id: a,
			child_id: b,
			type: "output_of",
			match_method: "manual",
			confidence: 1,
			note: "used in the cut",
		});
		expect(() =>
			linkAssets(db, { parent_id: a, child_id: a, type: "ingredient" }, ME),
		).toThrow(/itself/);
		expect(() =>
			linkAssets(db, { parent_id: a, child_id: b, type: "sidecar_of" }, ME),
		).toThrow(/type is one of ingredient, derived_from, output_of/);
		expect(() =>
			linkAssets(db, { parent_id: a, child_id: 99, type: "ingredient" }, ME),
		).toThrow(NotFoundError);
		unlink(db, link, ME);
		expect(db.prepare("SELECT count(*) AS n FROM relationships").get()).toEqual(
			{ n: 0 },
		);
		expect(() => unlink(db, link, ME)).toThrow(NotFoundError);
	});
});

describe("the thumbnail an edit is shown by (D52)", () => {
	/** An asset found at `name` in a root, as a scan records it. */
	function found(db: DatabaseSync, name: string, n: string): number {
		const id = Number(createRow(db, "assets", { kind: "produced" }, PERSON));
		let root = (
			db.prepare("SELECT id FROM roots LIMIT 1").get() as
				{ id: number } | undefined
		)?.id;
		if (root === undefined)
			root = Number(
				createRow(
					db,
					"roots",
					{ name: "media", folder_in_project: "media" },
					PERSON,
				),
			);
		const run = startRun(db, { kind: "scan", tool: TEST_TOOL, now: AT });
		createRow(
			db,
			"contents",
			{ sha256: sha(n), size: 10, asset_id: id, first_run_id: run },
			{ actor: { kind: "tool", name: "t", runId: run }, now: AT },
		);
		placeWriter(db)({
			sha256: sha(n),
			rootId: root,
			path: name,
			modifiedMs: 0,
			runId: run,
		});
		finishRun(db, run, { outcome: "ok", now: AT });
		return id;
	}
	function edit() {
		const { db, id } = withAsset({ is_output: true });
		return {
			db,
			film: id,
			poster: found(db, "stills/poster.JPG", "a"),
			other: found(db, "stills/other.png", "b"),
			clip: found(db, "takes/take-01.mp4", "c"),
		};
	}

	it("links one image to the edit, replaces it on a new pick, and clears it, each in the history", () => {
		const { db, film, poster, other } = edit();
		expect(thumbnailOf(db, film)).toBeNull();
		const first = setThumbnail(db, film, poster, ME);
		expect(row(db, "relationships", first!)).toMatchObject({
			parent_id: film,
			child_id: poster,
			type: "thumbnail_of",
			match_method: "manual",
		});
		expect(setThumbnail(db, film, poster, ME)).toBe(first);
		const second = setThumbnail(db, film, other, ME);
		expect(thumbnailOf(db, film)).toBe(other);
		expect(
			db
				.prepare(
					"SELECT count(*) AS n FROM relationships WHERE type = 'thumbnail_of'",
				)
				.get(),
		).toEqual({ n: 1 });
		expect(setThumbnail(db, film, null, ME)).toBeNull();
		expect(thumbnailOf(db, film)).toBeNull();
		const kept = historyOf(db, "relationships", first!).concat(
			historyOf(db, "relationships", second!),
		);
		expect(kept.every((h) => h.actor === PERSON.actor.name)).toBe(true);
		expect(kept.length).toBeGreaterThanOrEqual(4);
	});

	it("takes only a JPEG or PNG the catalog has found, for a finished edit", () => {
		const { db, film, poster, clip } = edit();
		expect(() => setThumbnail(db, film, clip, ME)).toThrow(/JPEG or PNG/);
		const unfiled = Number(
			createRow(db, "assets", { kind: "produced" }, PERSON),
		);
		expect(() => setThumbnail(db, film, unfiled, ME)).toThrow(/JPEG or PNG/);
		expect(() => setThumbnail(db, film, film, ME)).toThrow(/own thumbnail/);
		expect(() => setThumbnail(db, film, 999, ME)).toThrow(NotFoundError);
		expect(() => setThumbnail(db, poster, film, ME)).toThrow(/finished edit/);
		setRemoved(db, poster, true, ME);
		expect(() => setThumbnail(db, film, poster, ME)).toThrow(/removed/);
	});
});

describe("editSettings", () => {
	it("changes the project's settings, and refuses others or an empty name", () => {
		const { db } = withAsset();
		expect(
			editSettings(
				db,
				{ name: " Film ", author: "A. Maker", description: "" },
				ME,
			),
		).toEqual(["name", "author"]);
		expect(row(db, "meta", "name", "key").value).toBe("Film");
		expect(() => editSettings(db, { project_id: "x" }, ME)).toThrow(
			/no field project_id/,
		);
		expect(() => editSettings(db, { name: "  " }, ME)).toThrow(/needs a name/);
		expect(() => editSettings(db, { author: 5 }, ME)).toThrow(/takes text/);
	});

	it("takes the identity link only as an https address, or empty", () => {
		const { db } = withAsset();
		expect(
			editSettings(
				db,
				{ cawg_identity_url: " https://example.org/.well-known/id.json " },
				ME,
			),
		).toEqual(["cawg_identity_url"]);
		expect(row(db, "meta", "cawg_identity_url", "key").value).toBe(
			"https://example.org/.well-known/id.json",
		);
		for (const bad of [
			"example.org/id",
			"http://example.org/id",
			"javascript:alert(1)",
			"file:///C:/id.json",
			"https://user:secret@example.org/",
		])
			expect(() => editSettings(db, { cawg_identity_url: bad }, ME)).toThrow(
				/https:\/\//,
			);
		expect(editSettings(db, { cawg_identity_url: "" }, ME)).toEqual([
			"cawg_identity_url",
		]);
	});
});

describe("where a signed copy is published (D56)", () => {
	/** A second signing of the sample's film, never published; `kind` "asset" for a source's own signing. */
	function newSigning(db: DatabaseSync, kind = "output") {
		return Number(
			db
				.prepare(
					`INSERT INTO signatures (asset_id, kind, version, source_sha256, signed_sha256, run_id, engine, engine_version,
					   certificate_sha256, signer_name, definition, statement_id, statement, status, signed_at)
					 SELECT asset_id, ?, 2, source_sha256, signed_sha256, run_id, engine, engine_version,
					   certificate_sha256, signer_name, definition, statement_id, statement, status, signed_at
					 FROM signatures ORDER BY id LIMIT 1`,
				)
				.run(kind).lastInsertRowid,
		);
	}

	it("makes the publication with the first address, under the person's name, with history", () => {
		const db = sample();
		const id = newSigning(db);
		expect(publicationOf(db, id)).toBeNull();
		const p = setPublication(
			db,
			id,
			{ file_url: " https://media.example.org/film v2.mp4 " },
			ME,
		);
		expect(p).toMatchObject({
			signatureId: id,
			// As a browser writes it.
			fileUrl: "https://media.example.org/film%20v2.mp4",
			pageUrl: "",
			withheld: [],
		});
		expect(historyOf(db, "publications", p!.id)).toEqual([
			{
				actor_kind: "person",
				actor: "A. Maker",
				field: "file_url",
				new_value: '"https://media.example.org/film%20v2.mp4"',
				note: "",
			},
		]);
	});

	it("changes and empties an address, keeping where it was in history", () => {
		const db = sample();
		const id = Number(
			(
				db.prepare("SELECT signature_id FROM publications").get() as {
					signature_id: number;
				}
			).signature_id,
		);
		const before = publicationOf(db, id)!;
		setPublication(
			db,
			id,
			{ page_url: "https://example.org/films/film-v1" },
			ME,
		);
		const p = setPublication(db, id, { file_url: "" }, ME);
		expect(p).toMatchObject({
			fileUrl: "",
			pageUrl: "https://example.org/films/film-v1",
		});
		const history = historyOf(db, "publications", before.id);
		expect(history.at(-1)).toMatchObject({
			field: "file_url",
			new_value: '""',
		});
		expect(history.map((h) => h.new_value)).toContain(
			JSON.stringify(before.fileUrl),
		);
		// Setting what is already there changes nothing.
		const count = history.length;
		setPublication(db, id, { file_url: "" }, ME);
		expect(historyOf(db, "publications", before.id)).toHaveLength(count);
	});

	it("makes nothing when only empty addresses are given to a copy never published", () => {
		const db = sample();
		const id = newSigning(db);
		expect(
			setPublication(db, id, { file_url: "", page_url: " " }, ME),
		).toBeNull();
		expect(publicationOf(db, id)).toBeNull();
	});

	it("takes only https addresses, and only these two fields", () => {
		const db = sample();
		const id = newSigning(db);
		for (const bad of [
			"http://media.example.org/film.mp4",
			"javascript:alert(1)",
			"//media.example.org/film.mp4",
			"media.example.org/film.mp4",
			"https://user:pass@media.example.org/film.mp4",
			"file:///C:/films/film.mp4",
		])
			expect(() => setPublication(db, id, { file_url: bad }, ME), bad).toThrow(
				/must be a full web address starting https:\/\//,
			);
		expect(() => setPublication(db, id, { page_url: 5 }, ME)).toThrow(
			/takes a web address/,
		);
		expect(() =>
			setPublication(db, id, { withheld: ["ingredient.note"] }, ME),
		).toThrow(/has no field withheld/);
		expect(() =>
			setPublication(db, id, { signature_id: 1, file_url: "" }, ME),
		).toThrow(/has no field signature_id/);
		expect(() => setPublication(db, id, {}, ME)).toThrow(/Say where/);
		expect(publicationOf(db, id)).toBeNull();
	});

	it("is only for a signed copy of a finished edit", () => {
		const db = sample();
		expect(() =>
			setPublication(db, 999, { file_url: "https://example.org/a.mp4" }, ME),
		).toThrow(NotFoundError);
		const own = newSigning(db, "asset");
		expect(() =>
			setPublication(db, own, { file_url: "https://example.org/a.mp4" }, ME),
		).toThrow(/finished edit/);
	});
});

describe("editAssets", () => {
	it("sets the same values on several assets, each with its own history, under the person's name", () => {
		const db = sample();
		const changed = editAssets(
			db,
			[1, 2, 2],
			{ kind: "archival", origin_class: "print" },
			{ ...ME, note: "Scanned prints" },
		);
		expect(Object.keys(changed).map(Number)).toEqual([1, 2]);
		for (const id of [1, 2]) {
			expect(row(db, "assets", id)).toMatchObject({
				kind: "archival",
				origin_class: "print",
				origin_class_confirmed: 1,
				origin_class_source: "user",
			});
			// The newest change to the field is this edit's.
			expect(
				historyOf(db, "assets", id)
					.filter((h) => h.field === "origin_class")
					.at(-1),
			).toMatchObject({
				actor_kind: "person",
				actor: PERSON.actor.name,
				new_value: JSON.stringify("print"),
				note: "Scanned prints",
			});
		}
	});

	it("confirms each asset's source type as it is, with history, when that is all it is given", () => {
		const db = sample();
		for (const id of [1, 2])
			editAsset(db, id, { origin_class_confirmed: false }, ME);
		const before = [1, 2].map((id) => row(db, "assets", id));
		const changed = editAssets(
			db,
			[1, 2],
			{ origin_class_confirmed: true },
			{ ...ME, note: "Checked them all" },
		);
		expect(changed).toEqual({
			1: ["origin_class_confirmed"],
			2: ["origin_class_confirmed"],
		});
		for (const [i, id] of [1, 2].entries()) {
			expect(row(db, "assets", id)).toMatchObject({
				origin_class: before[i].origin_class,
				origin_class_source: before[i].origin_class_source,
				origin_class_confirmed: 1,
			});
			expect(
				historyOf(db, "assets", id)
					.filter((h) => h.field === "origin_class_confirmed")
					.at(-1),
			).toMatchObject({
				actor_kind: "person",
				actor: PERSON.actor.name,
				new_value: JSON.stringify(true),
				note: "Checked them all",
			});
		}
	});

	it("confirms a source type it sets, even one an asset already had", () => {
		const db = sample();
		const cls = row(db, "assets", 1).origin_class as string;
		editAsset(db, 1, { origin_class_confirmed: false }, ME);
		editAssets(db, [1], { origin_class: cls }, ME);
		expect(row(db, "assets", 1)).toMatchObject({
			origin_class: cls,
			origin_class_confirmed: 1,
		});
	});

	it("changes nothing when one asset cannot take the values, and names it", () => {
		const db = sample();
		const before = row(db, "assets", 1);
		expect(() => editAssets(db, [1, 99], { kind: "archival" }, ME)).toThrow(
			NotFoundError,
		);
		expect(row(db, "assets", 1)).toEqual(before);
	});

	it("takes only a kind, a source type and its confirmation, for a list of asset ids", () => {
		const db = sample();
		for (const [ids, fields] of [
			[[], { kind: "archival" }],
			["1", { kind: "archival" }],
			[[1.5], { kind: "archival" }],
			[[0], { kind: "archival" }],
			[[1], {}],
			[[1], { title: "x" }],
			[[1], { kind: "film" }],
			[[1], { origin_class: "nothing" }],
		] as const)
			expect(
				() => editAssets(db, ids, fields as Record<string, unknown>, ME),
				JSON.stringify([ids, fields]),
			).toThrow(EditError);
		expect(() =>
			editAssets(
				db,
				Array.from({ length: 1001 }, (_, i) => i + 1),
				{ kind: "archival" },
				ME,
			),
		).toThrow(/At most 1000/);
	});
});
