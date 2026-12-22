// Make the sample project (sample/) in a folder of its own, for
// `npm run sample`. Everything it writes is inside that folder: the project,
// a settings file and a throwaway certificate. This machine's own settings
// and projects are never read or changed, because the machine it works as
// (`machine`) has its settings in there too.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import {
	editAsset,
	setThumbnail,
} from "@provenancetracker/core/catalog/edits.ts";
import type { Actor } from "@provenancetracker/core/catalog/edit.ts";
import { saveStatement } from "@provenancetracker/core/catalog/timelines.ts";
import type { Machine } from "@provenancetracker/core-node/machine.ts";
import { importFiles } from "@provenancetracker/core-node/pipeline.ts";
import {
	createProject,
	openProject,
	type OpenProject,
} from "@provenancetracker/core-node/project.ts";
import { addRoot } from "@provenancetracker/core-node/roots.ts";
import { updateSettings } from "@provenancetracker/core-node/settings.ts";
import { setSigning } from "@provenancetracker/core-node/sign/signing-settings.ts";
import { importTimeline } from "@provenancetracker/core-node/timeline-import.ts";
import { TOOL } from "@provenancetracker/core-node/tool.ts";
import { findOpenssl } from "./openssl.mjs";

const REPO = path.join(import.meta.dirname, "..", "..");
export const SAMPLE = path.join(REPO, "sample");

interface SampleDescription {
	name: string;
	person: string;
	film: {
		file: string;
		title: string;
		publicTitle: string;
		timeline: string;
		statement: string;
	};
	assets: Array<{
		file: string;
		title: string;
		kind: string;
		originClass: string;
	}>;
}

export interface MadeSample {
	/** The project folder. */
	folder: string;
	/** The settings file the app must be started with. */
	settingsPath: string;
	/** Whether a throwaway certificate was made, so signing can be tried. */
	canSign: boolean;
}

/** A folder as a timeline names it: file://localhost/P%3A/some%20folder */
export function fileAddress(folder: string): string {
	return `file://localhost/${folder
		.split(/[\\/]/)
		.filter(Boolean)
		.map(encodeURIComponent)
		.join("/")}`;
}

function assetOfFile(project: OpenProject, file: string): number {
	const row = project.db
		.prepare(
			`SELECT c.asset_id AS id FROM contents c
			 JOIN locations l ON l.content_sha256 = c.sha256 WHERE l.path = ?`,
		)
		.get(file) as { id: number } | undefined;
	if (!row) throw new Error(`The sample's ${file} was not found by the scan`);
	return row.id;
}

/** Make the sample project inside `folder`, which must exist and be empty. */
export async function makeSample(
	folderIn: string,
	opts: { openssl?: string | null; home?: string } = {},
): Promise<MadeSample> {
	const folder = realpathSync.native(folderIn);
	const sample = JSON.parse(
		readFileSync(path.join(SAMPLE, "sample.json"), "utf8"),
	) as SampleDescription;
	const machine: Machine = {
		platform: process.platform,
		env: {},
		home: opts.home ?? folder,
		settingsPath: path.join(folder, "settings.json"),
	};
	const actor: Actor = { kind: "person", name: sample.person };
	updateSettings(machine.settingsPath, (s) => {
		s.person = sample.person;
	});

	const projectFolder = path.join(folder, "Sample project");
	const media = path.join(projectFolder, "media");
	mkdirSync(projectFolder);
	cpSync(path.join(SAMPLE, "media"), media, { recursive: true });
	createProject(projectFolder, { name: sample.name, machine });
	const project = openProject(projectFolder, { machine });
	try {
		addRoot(project, machine, { name: "Media", folder: media, actor });
		await importFiles(project, machine);

		const edit = { actor, tool: TOOL };
		for (const a of sample.assets)
			editAsset(
				project.db,
				assetOfFile(project, a.file),
				{ title: a.title, kind: a.kind, origin_class: a.originClass },
				edit,
			);
		const film = assetOfFile(project, sample.film.file);
		editAsset(
			project.db,
			film,
			{
				is_output: true,
				title: sample.film.title,
				public_title: sample.film.publicTitle,
			},
			edit,
		);
		const timeline = readFileSync(
			path.join(SAMPLE, sample.film.timeline),
			"utf8",
		).replaceAll("{{MEDIA}}", fileAddress(media));
		await importTimeline(project, machine, {
			outputAssetId: film,
			bytes: Buffer.from(timeline, "utf8"),
			fileName: sample.film.timeline,
		});
		setThumbnail(
			project.db,
			film,
			assetOfFile(project, "generated-still.png"),
			edit,
		);
		saveStatement(
			project.db,
			film,
			{ text: sample.film.statement, author: sample.person },
			{ actor },
		);

		const openssl = opts.openssl === undefined ? findOpenssl() : opts.openssl;
		if (openssl) {
			const keys = path.join(folder, "throwaway-certificate");
			execFileSync(
				process.execPath,
				[path.join(REPO, "scripts", "generate-dev-cert.mjs"), keys],
				{ stdio: "pipe" },
			);
			await setSigning(machine, project.projectId, {
				certificate: path.join(keys, "c2pa-dev-cert.pem"),
				privateKey: path.join(keys, "c2pa-dev-key.pem"),
			});
		}
		return {
			folder: projectFolder,
			settingsPath: machine.settingsPath,
			canSign: openssl !== null,
		};
	} finally {
		project.db.close();
	}
}
