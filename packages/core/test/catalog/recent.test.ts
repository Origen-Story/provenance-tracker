import { describe, it, expect } from "vitest";
import { editRow } from "../../src/catalog/edit.ts";
import {
	recentRuns,
	recentWork,
	signedCopies,
} from "../../src/catalog/recent.ts";
import { finishRun, startRun } from "../../src/catalog/runs.ts";
import { PERSON } from "../helpers/catalog.ts";
import { catalogsForTests } from "../helpers/catalog-tests.ts";

const { sample } = catalogsForTests();
const TOOL = { name: "provenancetracker", version: "0.3.0" };

describe("recentWork", () => {
	it("lists runs and a person's edits, newest first, one line for one field set on several assets in a minute", () => {
		const db = sample();
		for (const id of [1, 2])
			editRow(
				db,
				"assets",
				id,
				{ origin_class: "digitalCreation" },
				{ ...PERSON, now: "2099-01-01T10:00:05.000Z" },
			);
		editRow(
			db,
			"assets",
			3,
			{ title: "Titles" },
			{ ...PERSON, now: "2099-01-01T11:00:00.000Z" },
		);
		const scan = startRun(db, {
			kind: "scan",
			tool: TOOL,
			now: "2099-01-01T09:00:00.000Z",
		});
		finishRun(db, scan, {
			outcome: "ok",
			summary: { counts: { newAssets: 12, newVersions: 0, gone: 1 } },
			now: "2099-01-01T09:01:00.000Z",
		});
		const sign = startRun(db, {
			kind: "sign",
			tool: TOOL,
			now: "2099-01-01T12:00:00.000Z",
		});
		finishRun(db, sign, {
			outcome: "ok",
			summary: { asset: 4, version: 2, kind: "output" },
			now: "2099-01-01T12:00:00.000Z",
		});
		expect(recentWork(db, 4)).toEqual([
			{
				type: "run",
				at: "2099-01-01T12:00:00.000Z",
				kind: "sign",
				outcome: "ok",
				numbers: { version: 2 },
				asset: { id: 4, title: "Finished film" },
			},
			{
				type: "edit",
				at: "2099-01-01T11:00:00.000Z",
				actor: "A. Maker",
				table: "assets",
				field: "title",
				rows: 1,
			},
			{
				type: "edit",
				at: "2099-01-01T10:00:05.000Z",
				actor: "A. Maker",
				table: "assets",
				field: "origin_class",
				rows: 2,
			},
			{
				type: "run",
				at: "2099-01-01T09:01:00.000Z",
				kind: "scan",
				outcome: "ok",
				numbers: { newAssets: 12, newVersions: 0, gone: 1 },
			},
		]);
		// The runs alone: no edits among them, newest first.
		expect(recentRuns(db, 2).map((r) => [r.kind, r.at])).toEqual([
			["sign", "2099-01-01T12:00:00.000Z"],
			["scan", "2099-01-01T09:01:00.000Z"],
		]);
	});
});

describe("signedCopies", () => {
	it("counts the signed copies and names the newest, by its own file too", () => {
		expect(signedCopies(sample())).toEqual({
			count: 1,
			newest: {
				assetId: 4,
				title: "Finished film",
				version: 1,
				fileName: "film.signed.v1.mp4",
				editFileName: "film.mp4",
			},
		});
	});

	it("leaves the copy's file name out when no scan sees it now", () => {
		const db = sample();
		const { signed_sha256 } = db
			.prepare("SELECT signed_sha256 FROM signatures")
			.get() as { signed_sha256: string };
		db.prepare(
			"UPDATE locations SET gone_run_id = last_seen_run_id WHERE content_sha256 = ?",
		).run(signed_sha256);
		expect(signedCopies(db).newest).toMatchObject({
			fileName: null,
			editFileName: "film.mp4",
		});
	});
});
