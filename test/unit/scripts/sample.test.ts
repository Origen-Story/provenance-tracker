// `npm run sample` makes a finished project from sample/, all of it inside
// the folder it is given.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { endExifTool } from "@provenancetracker/core-node/extract/exiftool.ts";
import {
	openProject,
	type OpenProject,
} from "@provenancetracker/core-node/project.ts";
import { signingStatus } from "@provenancetracker/core-node/sign/signing-settings.ts";
import type { Machine } from "@provenancetracker/core-node/machine.ts";
import {
	fileAddress,
	makeSample,
	SAMPLE,
	type MadeSample,
} from "../../../scripts/lib/sample.ts";
import { findOpenssl } from "../../../scripts/lib/openssl.mjs";

describe("the sample project", () => {
	let folder: string;
	let made: MadeSample;
	let machine: Machine;
	let project: OpenProject;

	beforeAll(async () => {
		// A space and a percent sign, as a real path may have.
		folder = realpathSync.native(
			mkdtempSync(path.join(tmpdir(), "pt sample 100% ")),
		);
		made = await makeSample(folder);
		machine = {
			platform: process.platform,
			env: {},
			home: folder,
			settingsPath: made.settingsPath,
		};
		project = openProject(made.folder, { machine });
	});
	afterAll(async () => {
		project?.db.close();
		await endExifTool();
		rmSync(folder, { recursive: true, force: true });
	});

	it("matches every source of the timeline to its file, by path", () => {
		const rows = project.db
			.prepare("SELECT match_method AS method, asset_id FROM timeline_sources")
			.all() as Array<{ method: string; asset_id: number | null }>;
		expect(rows).toHaveLength(4);
		expect(rows.map((r) => r.method)).toEqual(["path", "path", "path", "path"]);
	});

	it("leaves one file to classify, and confirms the others", () => {
		const open = project.db
			.prepare(
				`SELECT l.path FROM assets a
				 JOIN contents c ON c.asset_id = a.id
				 JOIN locations l ON l.content_sha256 = c.sha256
				 WHERE a.is_output = 0 AND a.origin_class_confirmed = 0`,
			)
			.all() as Array<{ path: string }>;
		expect(open.map((r) => r.path)).toEqual(["generated-music.mp3"]);
	});

	it("keeps everything inside its own folder", () => {
		expect(made.settingsPath.startsWith(folder)).toBe(true);
		expect(made.folder.startsWith(folder)).toBe(true);
		const settings = JSON.parse(readFileSync(made.settingsPath, "utf8"));
		expect(Object.keys(settings.projects)).toEqual([project.projectId]);
	});

	it.skipIf(!findOpenssl())(
		"can be signed with a throwaway certificate",
		async () => {
			expect(made.canSign).toBe(true);
			const status = await signingStatus(machine, project.projectId);
			expect(status.problem).toBeNull();
		},
	);

	it("has no media the description and the timeline don't use", () => {
		const text =
			readFileSync(path.join(SAMPLE, "sample.json"), "utf8") +
			readFileSync(path.join(SAMPLE, "timeline.xml"), "utf8");
		for (const file of readdirSync(path.join(SAMPLE, "media")))
			expect(text).toContain(file);
	});
});

describe("fileAddress", () => {
	it("writes a folder as a timeline does, on each system", () => {
		expect(fileAddress("C:\\My films\\100%")).toBe(
			"file://localhost/C%3A/My%20films/100%25",
		);
		expect(fileAddress("/Users/a/My films")).toBe(
			"file://localhost/Users/a/My%20films",
		);
	});
});
