// Pure: the C2PA manifest definitions the tracker signs (phase 4c).
//
// Output signing: the finished edit is the parent (`c2pa.opened`), every
// tracked asset the timeline places is a component (a `c2pa.placed` action
// per stretch of the edit where it plays, with its time range and IPTC
// digitalSourceType; D17), the image the creator picked is the claim
// thumbnail, and the creator statement rides along as
// `org.provenancetracker.creator_statement`. The statement and its numbers
// are built in one call from the same composition, so the text the creator
// wrote and the numbers it sits beside cannot disagree.
//
// Asset signing: one file, a `c2pa.created` action with the asset's class,
// or `c2pa.opened` on its own manifest when it already has one.
//
// The definitions are what c2patool takes with `-m` (see
// packages/core-node/src/sign/c2patool-sign.ts). Signer fields (key, certificate,
// timestamp URL) and ingredient file paths are added by that IO wrapper, so
// nothing here touches the disk or knows where a key lives. No absolute path
// goes into a manifest: titles are file names only.
//
// The unsigned CAWG identity assertion the old signer wrote is gone: c2patool
// 0.27.1 rejects a `cawg.identity` without a signature and reports the whole
// manifest as `assertion.required.missing`. A signed identity is written by
// the library engine (D55); the identity link is carried in `cawg.metadata`
// as the creator's web address (D87).

import path from "node:path";
import {
	sourceTypeUri,
	spectrumPosition,
	compositeClassFor,
} from "../origin-vocabulary.js";
import { positionsIn } from "../timeline/compose.js";
import { classClaimedByFile } from "../origin/classify.js";

export const STATEMENT_LABEL = "org.provenancetracker.creator_statement";
// v2 (2026-11-13) adds, for the public viewer: publicTitle on the output and
// on each ingredient (empty when not set), and per lane the compact
// `intervals` list (what plays when, by ingredient ref).
// v3: each unresolved clip carries its class (a per-clip override, such as a
// nested sequence the creator classed by hand) and its spectrum position.
export const STATEMENT_VERSION = 3;
export const PUBLIC_TITLE_MAX = 120;
export const PARENT_LABEL = "ing-parent";

const round = (n, places) =>
	n == null || !Number.isFinite(n) ? null : Number(n.toFixed(places));
const seconds = (n) => round(n, 3);
const percent = (n) => round(n, 2);

export function fileNameOf(p) {
	return String(p || "")
		.split(/[\\/]/)
		.pop();
}

// A public title is one line of plain text: whitespace (including line
// breaks) collapsed, control characters dropped, trimmed, capped.
export function cleanPublicTitle(value) {
	return (
		String(value ?? "")
			// Control characters are what this strips, so the regex has to name them.
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u001f\u007f]+/g, " ")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, PUBLIC_TITLE_MAX)
			.trim()
	);
}

// The output names itself by ref, like every asset (core/asset-ref.ts).
function requireRef(output) {
	if (!output?.ref) throw new Error("The output has no asset ref");
	return output.ref;
}

export function ingredientLabel(index) {
	return `ing-${index + 1}`;
}

/**
 * Next free `<name>.signed.v<N><ext>` beside the input. Never the input
 * itself, never an existing file. `exists` is injected so this stays pure.
 */
export function versionedSignedPath(inputPath, exists) {
	const ext = path.extname(inputPath);
	const base = inputPath
		.slice(0, inputPath.length - ext.length)
		.replace(/\.signed\.v\d+$/, "");
	for (let v = 1; v < 10000; v++) {
		const candidate = `${base}.signed.v${v}${ext}`;
		if (!exists(candidate)) return { path: candidate, version: v };
	}
	throw new Error(`No free signed-copy name beside ${inputPath}`);
}

// Sidecar manifests (D13): a source asset's signature is a `.c2pa` file beside
// it, named like the file without its extension, which is where C2PA readers
// look for one. Earlier signatures are kept as `<name>.v<N>.c2pa`.
function withoutExtension(p) {
	const ext = path.extname(p);
	return ext ? p.slice(0, p.length - ext.length) : p;
}

export function sidecarPathFor(inputPath) {
	return `${withoutExtension(inputPath)}.c2pa`;
}

export function archivedSidecarPath(inputPath, version) {
	return `${withoutExtension(inputPath)}.v${version}.c2pa`;
}

/**
 * What to do before writing an asset's sidecar.
 *
 * @param {object} a
 * @param {string} a.inputPath
 * @param {boolean} a.sidecarExists         a `.c2pa` is already at sidecarPathFor(inputPath)
 * @param {object|null} a.currentSignature  the signature row (this asset) whose signedPath is that file
 * @param {number} a.latestVersion           highest version recorded for this asset (0 if none)
 * @returns {{ action: 'write', version, sidecarPath }
 *   | { action: 'rotate', version, sidecarPath, archive: { signatureId, from, to } }
 *   | { action: 'refuse', reason }}
 */
export function planSidecar({
	inputPath,
	sidecarExists,
	currentSignature,
	latestVersion = 0,
}) {
	const sidecarPath = sidecarPathFor(inputPath);
	const version = latestVersion + 1;
	if (!sidecarExists) return { action: "write", version, sidecarPath };
	if (!currentSignature) {
		return {
			action: "refuse",
			reason: `${path.basename(sidecarPath)} is already beside this file and the tracker did not write it. Move or rename it, then sign again.`,
		};
	}
	return {
		action: "rotate",
		version,
		sidecarPath,
		archive: {
			signatureId: currentSignature.id,
			from: sidecarPath,
			to: archivedSidecarPath(inputPath, currentSignature.version),
		},
	};
}

// What a signed file says about itself, written to the C2PA 2.5 and CAWG
// specifications (D87). C2PA 2.0 removed the Schema.org CreativeWork and the
// training-and-mining assertions the tracker wrote before; their places are
// taken by C2PA's metadata assertion (a fixed list of fields: Appendix C), the
// CAWG metadata assertion (any field; Metadata Assertion 1.1) and the CAWG
// training-and-mining assertion (1.1). A signed file must read as valid in both
// readers the tracker carries, the library and c2patool; the signing tests
// read every one back with each. A reader still meets the old labels in
// sources signed elsewhere; reveal.ts reads both.
export const METADATA_LABEL = "c2pa.metadata";
export const CAWG_METADATA_LABEL = "cawg.metadata";
export const TRAINING_MINING_LABEL = "cawg.training-mining";

const DC = "http://purl.org/dc/elements/1.1/";

/**
 * The program it was made with and its IPTC digital source type, as
 * `c2pa.metadata`: two fields C2PA's own list allows (Appendix C). Null when
 * neither is known.
 *
 * The title is not here although C2PA 2.5 allows dc:title: the C2PA library
 * inside c2patool 0.27.1, and readers of its age, call a c2pa.metadata with
 * dc:title disallowed and the whole file invalid. It goes in cawg.metadata.
 */
export function metadataAssertion({
	creatorTool = "",
	digitalSourceType = "",
} = {}) {
	if (!creatorTool && !digitalSourceType) return null;
	const context = {};
	const fields = {};
	if (creatorTool) {
		context.xmp = "http://ns.adobe.com/xap/1.0/";
		fields["xmp:CreatorTool"] = creatorTool;
	}
	if (digitalSourceType) {
		context.Iptc4xmpExt = "http://iptc.org/std/Iptc4xmpExt/2008-02-29/";
		fields["Iptc4xmpExt:DigitalSourceType"] = digitalSourceType;
	}
	return { label: METADATA_LABEL, data: { "@context": context, ...fields } };
}

/**
 * What it is called and who made it, as `cawg.metadata`, which takes any
 * field: the title (dc:title), the creator (dc:creator), whom for
 * (dc:publisher), and the identity link as the creator's web address in
 * IPTC's contact info (Iptc4xmpCore:CiUrlWork). Null when there is none. The
 * identity assertion lists it among what it vouches for, which CAWG Metadata
 * Assertion 1.2 recommends.
 */
export function cawgMetadataAssertion({
	title = "",
	authorName = "",
	organization = "",
	identityUrl = "",
} = {}) {
	if (!title && !authorName && !organization && !identityUrl) return null;
	const context = {};
	const fields = {};
	if (title || authorName || organization) context.dc = DC;
	if (title) fields["dc:title"] = title;
	if (authorName) fields["dc:creator"] = [authorName];
	if (organization) fields["dc:publisher"] = [organization];
	if (identityUrl) {
		context.Iptc4xmpCore = "http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/";
		fields["Iptc4xmpCore:CreatorContactInfo"] = {
			"Iptc4xmpCore:CiUrlWork": identityUrl,
		};
	}
	return {
		label: CAWG_METADATA_LABEL,
		data: { "@context": context, ...fields },
	};
}

// The opt-out from AI training and data mining (CAWG Training and Data Mining
// Assertion 1.1). "notAllowed" for every use the specification names.
export function trainingMiningAssertion() {
	return {
		label: TRAINING_MINING_LABEL,
		data: {
			entries: {
				"cawg.ai_generative_training": { use: "notAllowed" },
				"cawg.ai_inference": { use: "notAllowed" },
				"cawg.ai_training": { use: "notAllowed" },
				"cawg.data_mining": { use: "notAllowed" },
			},
		},
	};
}

/**
 * The C2PA specification the definitions are written to. Declaring it says
 * the manifest holds nothing that version deprecates (C2PA 2.5, 10.2.3).
 * Checked on 1 Dec 2026 for both engines (c2pa-rs 0.92.2 in the library,
 * 0.90.1 in c2patool 0.27.1) on an image and a video: a version 2 claim, the
 * BMFF hash v3, the plain claim thumbnail, the integer x5chain label, and
 * none of the deprecated assertions. A newer specification is declared only
 * after the same check.
 */
export const SPEC_VERSION = "2.5.0";

function generatorInfo(generator) {
	return { ...generator, specVersion: SPEC_VERSION };
}

// The assertions after the actions, the same for an asset and an edit.
function describedBy({
	title,
	creatorTool,
	digitalSourceType,
	authorName,
	organization,
	identityUrl,
	trainingMiningOptOut,
}) {
	const out = [
		metadataAssertion({ creatorTool, digitalSourceType }),
		cawgMetadataAssertion({ title, authorName, organization, identityUrl }),
		trainingMiningOptOut ? trainingMiningAssertion() : null,
	];
	return out.filter((a) => a !== null);
}

function softwareAgent(name) {
	return name ? { softwareAgent: { name } } : {};
}

/**
 * Manifest for signing one asset at ingest.
 *
 * @param {object} a
 * @param {string} a.title               file name
 * @param {string} a.originClass          the asset's class in the tracker
 * @param {boolean} [a.isAiGenerated]     the signer says a model made it; wins over the class
 * @param {boolean} [a.hasManifest]       the file already carries credentials
 * @param {string} [a.toolUsed]           what made the file
 * @param {string} [a.authorName]         who made it
 * @param {string} [a.organization]       for whom
 * @param {string} [a.identityUrl]        where the creator's identity is published
 * @param {boolean} [a.trainingMiningOptOut=true] ask that it not be used to train or mine
 * @param {object} a.generator            { name, version } of this program
 * @returns {{ definition: object, ingredients: Array<{label, relationship, title, useInput: true}> }}
 */
export function buildAssetManifest({
	title,
	originClass,
	isAiGenerated = false,
	hasManifest = false,
	toolUsed = "",
	authorName = "",
	organization = "",
	identityUrl = "",
	trainingMiningOptOut = true,
	generator,
}) {
	const assertions = [];
	const ingredients = [];
	if (hasManifest) {
		// The file's own credentials stay as the parent; this manifest adds the
		// creator's signature on top rather than replacing them.
		ingredients.push({
			label: PARENT_LABEL,
			relationship: "parentOf",
			title,
			useInput: true,
		});
		assertions.push({
			label: "c2pa.actions.v2",
			data: {
				actions: [
					{
						action: "c2pa.opened",
						...softwareAgent(toolUsed),
						parameters: { ingredientIds: [PARENT_LABEL] },
					},
				],
				// Opened and signed with nothing else done to it: C2PA 2.5
				// (16.4.1.3) requires true for exactly this.
				allActionsIncluded: true,
			},
		});
	} else {
		const sourceType = isAiGenerated
			? sourceTypeUri("trainedAlgorithmicMedia")
			: sourceTypeUri(originClass);
		if (!sourceType)
			throw new Error(
				"Set the asset's origin class before signing: a new manifest has to say how the file was made.",
			);
		assertions.push({
			label: "c2pa.actions.v2",
			data: {
				actions: [
					{
						action: "c2pa.created",
						digitalSourceType: sourceType,
						...softwareAgent(toolUsed),
					},
				],
				// How it was made is said; what was done to it since is not known
				// to the tracker (C2PA 2.5, 16.4.1.3).
				allActionsIncluded: false,
			},
		});
	}
	assertions.push(
		...describedBy({
			title,
			creatorTool: toolUsed,
			// A file with its own credentials says how it was made itself.
			digitalSourceType: hasManifest
				? ""
				: isAiGenerated
					? sourceTypeUri("trainedAlgorithmicMedia")
					: sourceTypeUri(originClass),
			authorName,
			organization,
			identityUrl,
			trainingMiningOptOut,
		}),
	);
	return {
		definition: {
			claim_generator_info: [generatorInfo(generator)],
			title,
			assertions,
		},
		ingredients,
	};
}

// Seconds each matched asset is present in a lane, from the composition
// intervals (so stacked or repeated uses of one asset are not double counted).
function presenceByAsset(composition) {
	const out = new Map();
	for (const lane of ["picture", "audio"]) {
		for (const iv of composition?.[lane]?.intervals || []) {
			const len = (iv.endSeconds ?? 0) - (iv.startSeconds ?? 0);
			const keys = new Set(
				(iv.layers || []).map((l) => l.matchedAssetRef).filter(Boolean),
			);
			for (const k of keys) {
				const entry = out.get(k) || { picture: 0, audio: 0 };
				entry[lane] += len;
				out.set(k, entry);
			}
		}
	}
	return out;
}

// What plays when, compactly: per interval the spectrum positions and the
// ingredients (by ref) playing, top track first, plus how many layers are not
// tracked assets (editor titles, unmatched clips). Adjacent intervals that
// read the same are merged. This is what the public viewer draws, so the strip
// is covered by the signature, not rebuilt from a timeline that may have moved.
export function compactIntervals(lane, refOf) {
	const out = [];
	for (const iv of lane?.intervals || []) {
		const refs = [];
		let untracked = 0;
		for (const l of iv.layers || []) {
			const ref = l.matchedAssetRef ? refOf.get(l.matchedAssetRef) : undefined;
			if (ref) {
				if (!refs.includes(ref)) refs.push(ref);
			} else untracked++;
		}
		const entry = {
			start: seconds(iv.startSeconds),
			end: seconds(iv.endSeconds),
			positions: [...(iv.positions || [])],
			refs,
			...(untracked ? { untracked } : {}),
		};
		const prev = out[out.length - 1];
		if (
			prev &&
			prev.end === entry.start &&
			prev.positions.join() === entry.positions.join() &&
			prev.refs.join() === entry.refs.join() &&
			(prev.untracked || 0) === untracked
		) {
			prev.end = entry.end;
		} else {
			out.push(entry);
		}
	}
	return out;
}

function laneSummary(lane, refOf) {
	if (!lane) return null;
	const stat = (s) => ({
		seconds: seconds(s?.seconds),
		percent: percent(s?.percent ?? 0),
	});
	return {
		byPosition: Object.fromEntries(
			Object.entries(lane.byPosition || {}).map(([p, s]) => [p, stat(s)]),
		),
		mixed: {
			...stat(lane.mixed),
			combos: Object.fromEntries(
				Object.entries(lane.mixed?.combos || {}).map(([k, s]) => [k, stat(s)]),
			),
		},
		gap: stat(lane.gap),
		intervals: compactIntervals(lane, refOf),
	};
}

function trackName(seg) {
	return `${seg.trackKind === "audio" ? "A" : "V"}${seg.trackIndex}`;
}

/**
 * The refs of the assets a timeline places, in order of first use, without
 * the output itself. `segments` are the effective segments timelines.js
 * returns; each names its asset by `matchedAssetRef` (core/asset-ref.ts).
 */
export function placedAssetRefs(segments, outputRef) {
	const keys = [];
	const seen = new Set();
	const ordered = [...(segments || [])].sort(
		(a, b) =>
			a.startFrame - b.startFrame || (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
	);
	for (const s of ordered) {
		if (!s.enabled || !s.matchedAssetRef) continue;
		const k = s.matchedAssetRef;
		if (k === outputRef || seen.has(k)) continue;
		seen.add(k);
		keys.push(k);
	}
	return keys;
}

/**
 * The creator statement as it is signed. Also what the Statement tab shows,
 * so the creator reads exactly what will go into the file.
 *
 * @param {object} a
 * @param {object} a.output        { ref, filePath, originClass }
 * @param {object} a.timeline      { sequenceName, fps, durationFrames }
 * @param {object} a.composition   breakdown.composition
 * @param {Array}  a.segments      effective segments
 * @param {Map}    a.assets        asset ref -> asset (filePath, originClass, originClassConfirmed,
 *                                 originClassSource, originClassNote, aiAssisted, signedBy,
 *                                 signerName, c2paSummary)
 * @param {object} a.statement     { text, authorName, organization, softwareAgent }
 * @param {string} a.statedAt      ISO time the statement is signed
 * @param {Iterable<string>} [a.credentialsLeftOut] refs of the assets whose own credentials
 *                                 are kept out of the signed file (D62). The statement then says
 *                                 nothing that came from them: not who signed them, and not the
 *                                 class they claim (D64). That the file had credentials stays.
 */
export function buildCreatorStatement({
	output,
	timeline,
	composition,
	segments,
	assets,
	statement = {},
	statedAt,
	// No default, as for the thumbnail below.
	credentialsLeftOut,
}) {
	const leftOut = new Set(credentialsLeftOut ?? []);
	const presence = presenceByAsset(composition);
	const outputClass = outputClassOf(output, composition);
	const placed = placedAssetRefs(segments, requireRef(output));
	const refOf = new Map(placed.map((k, i) => [k, ingredientLabel(i)]));
	const ingredients = placed.map((k, i) => {
		const a = assets.get(k) || {};
		const claimed = classClaimedByFile(a.c2paSummary);
		const on = presence.get(k) || { picture: 0, audio: 0 };
		return {
			ref: ingredientLabel(i),
			title: fileNameOf(a.filePath),
			publicTitle: cleanPublicTitle(a.publicTitle),
			originClass: a.originClass || "unknown",
			digitalSourceType: sourceTypeUri(a.originClass),
			position: spectrumPosition(a.originClass, { aiAssisted: !!a.aiAssisted }),
			classSetBy: a.originClassConfirmed ? "creator" : "proposal",
			fileCredentials: claimed.credentials,
			classClaimedByFile: leftOut.has(k) ? null : claimed.originClass,
			// "unverified" (origin-vocabulary.js) is carried as it is: the
			// credentials name this signer and the signature did not verify.
			// A reader of the statement must say it that way, never "signed by".
			signedBy: leftOut.has(k) ? "" : a.signedBy || "",
			signerName: leftOut.has(k) ? "" : a.signerName || "",
			aiAssisted: !!a.aiAssisted,
			note: a.originClassNote || "",
			pictureSeconds: seconds(on.picture),
			audioSeconds: seconds(on.audio),
		};
	});
	const unresolved = [];
	let generated = 0;
	for (const s of segments || []) {
		if (!s.enabled) continue;
		if (s.sourceKind === "generator") {
			generated++;
			continue;
		}
		if (s.matchedAssetRef) continue;
		unresolved.push({
			clip: s.clipName || s.name || s.sourceName || "",
			track: trackName(s),
			startSeconds: seconds(
				s.startSeconds ?? (timeline?.fps ? s.startFrame / timeline.fps : null),
			),
			endSeconds: seconds(
				s.endSeconds ?? (timeline?.fps ? s.endFrame / timeline.fps : null),
			),
			reason:
				s.sourceKind === "sequence" ? "nested sequence" : "no tracked asset",
			originClass: s.originClass || "unknown",
			position: spectrumPosition(s.originClass || "unknown", {
				aiAssisted: !!s.aiAssisted,
			}),
		});
	}
	return {
		version: STATEMENT_VERSION,
		statedAt,
		text: String(statement.text || "").trim(),
		author: statement.authorName || "",
		organization: statement.organization || "",
		editedWith: statement.softwareAgent || "",
		output: {
			title: fileNameOf(output.filePath),
			publicTitle: cleanPublicTitle(output.publicTitle),
			originClass: outputClass,
			digitalSourceType: sourceTypeUri(outputClass),
			sequence: timeline?.sequenceName || "",
			durationSeconds: seconds(composition?.durationSeconds),
			fps: round(timeline?.fps ?? composition?.fps, 3),
		},
		composition: {
			picture: laneSummary(composition?.picture, refOf),
			audio: laneSummary(composition?.audio, refOf),
		},
		ingredients,
		unresolved,
		editorGeneratedClips: generated,
	};
}

// The output's class: the one on the edit once a person has confirmed it
// (the classifier keeps a confirmed class too), else what the composition
// says. A confirmed proposal is the composition's class already, so this
// signs the same term either way; what its origin is, a plain `composite`
// the tracker proposed or one a person chose, is catalog/composition.ts
// originOf's to say (D92).
export function outputClassOf(output, composition) {
	if (
		output.originClassConfirmed &&
		output.originClass &&
		output.originClass !== "unknown"
	)
		return output.originClass;
	return compositeClassFor(positionsIn(composition));
}

/**
 * Where each placed asset plays in the finished edit, in the edit's own
 * seconds: per asset ref, one entry per placement [start, end), in time
 * order (D17, D52). Every clip is a placement, so every cut stays visible: a
 * take cut into pieces that follow each other is one placement per piece, and
 * a picture and its sound offset from each other (a J- or L-cut) are two.
 * Only identical copies are dropped, the same asset over the same range, such
 * as a clip's picture with its linked sound or a stereo pair, since a reader
 * could not tell them apart. Disabled clips and the output itself are left
 * out. Without a frame rate the times are unknown, so the list is empty for
 * that asset.
 */
export function placementsOf(segments, outputRef, fps) {
	const out = new Map();
	const seen = new Set();
	for (const s of segments || []) {
		if (!s.enabled || !s.matchedAssetRef || s.matchedAssetRef === outputRef)
			continue;
		const list = out.get(s.matchedAssetRef) ?? [];
		out.set(s.matchedAssetRef, list);
		const start = seconds(s.startSeconds ?? (fps ? s.startFrame / fps : null));
		const end = seconds(s.endSeconds ?? (fps ? s.endFrame / fps : null));
		if (start === null || end === null || !(end > start)) continue;
		// Compared as written, to the millisecond: equal there means the same action.
		const key = JSON.stringify([s.matchedAssetRef, start, end]);
		if (seen.has(key)) continue;
		seen.add(key);
		list.push({ start, end });
	}
	for (const list of out.values())
		list.sort((a, b) => a.start - b.start || a.end - b.end);
	return out;
}

// A temporal region of interest (C2PA 2.4, 18.15.4.6): normal play time in
// seconds, start inclusive, end exclusive.
function temporalChange({ start, end }) {
	return {
		region: [
			{
				type: "temporal",
				time: { type: "npt", start: String(start), end: String(end) },
			},
		],
	};
}

// The claim thumbnail formats c2patool and the library both embed.
const THUMBNAIL_EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png" };

/**
 * A thumbnail image's format from its first bytes: "image/jpeg",
 * "image/png", or null for anything else. Pure: the caller reads the bytes.
 */
export function thumbnailFormatOf(bytes) {
	const b = bytes || [];
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
	const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
	if (png.every((x, i) => b[i] === x)) return "image/png";
	return null;
}

/**
 * The claim thumbnail's resource name: the image's SHA-256 and extension, so
 * the stored definition says which bytes went in without naming a path.
 */
export function thumbnailIdentifier({ sha256, format }) {
	const ext = THUMBNAIL_EXTENSIONS[format];
	if (!ext) throw new Error("A thumbnail is a JPEG or PNG image");
	if (!/^[0-9a-f]{64}$/.test(String(sha256 || "")))
		throw new Error("A thumbnail is named by its SHA-256");
	return `${sha256}.${ext}`;
}

/**
 * Manifest for signing a finished edit.
 *
 * `thumbnail` ({ sha256, format, filePath }) is the image the creator picked
 * to stand for the edit: it becomes the claim thumbnail, which verifiers show
 * (D17). The definition names it by hash; `resources` tells the signer which
 * file that name is. `credentialsLeftOut` is as for buildCreatorStatement.
 * @returns {{ definition: object, ingredients: Array<{label, relationship, title, filePath?, useInput?}>, resources: Array<{identifier, filePath}>, statement: object }}
 */
export function buildOutputManifest({
	output,
	timeline,
	composition,
	segments,
	assets,
	statement = {},
	statedAt,
	generator,
	// No default: a JS default would type it as null for TypeScript callers.
	thumbnail,
	trainingMiningOptOut = true,
	credentialsLeftOut,
}) {
	if (!output?.filePath) throw new Error("The output has no file to sign");
	if (!composition)
		throw new Error(
			"Import the timeline before signing: the statement is built from it",
		);
	const data = buildCreatorStatement({
		output,
		timeline,
		composition,
		segments,
		assets,
		statement,
		statedAt,
		credentialsLeftOut,
	});
	const keys = placedAssetRefs(segments, requireRef(output));

	const ingredients = [
		{
			label: PARENT_LABEL,
			relationship: "parentOf",
			title: data.output.title,
			useInput: true,
		},
	];
	const actions = [
		{
			action: "c2pa.opened",
			...(data.output.digitalSourceType
				? { digitalSourceType: data.output.digitalSourceType }
				: {}),
			...softwareAgent(statement.softwareAgent),
			parameters: { ingredientIds: [PARENT_LABEL] },
		},
	];
	// One placed action per placement of an ingredient, in time order, each
	// with its range (D17, D52). Every componentOf ingredient has at least one
	// (C2PA 2.4, 18.16.3), without a range if the times are unknown.
	const stretches = placementsOf(segments, requireRef(output), timeline?.fps);
	const placed = [];
	keys.forEach((k, i) => {
		const a = assets.get(k) || {};
		const label = ingredientLabel(i);
		ingredients.push({
			label,
			relationship: "componentOf",
			title: fileNameOf(a.filePath),
			filePath: a.filePath,
		});
		const dst = sourceTypeUri(a.originClass);
		const action = (range) => ({
			action: "c2pa.placed",
			...(dst ? { digitalSourceType: dst } : {}),
			parameters: { ingredientIds: [label] },
			...(range ? { changes: [temporalChange(range)] } : {}),
		});
		const ranges = stretches.get(k) ?? [];
		if (ranges.length === 0) placed.push({ order: [-1, i], act: action(null) });
		for (const r of ranges)
			placed.push({ order: [r.start, i], act: action(r) });
	});
	placed.sort((x, y) => x.order[0] - y.order[0] || x.order[1] - y.order[1]);
	actions.push(...placed.map((p) => p.act));

	const resources = [];
	let thumbnailRef = null;
	if (thumbnail) {
		const identifier = thumbnailIdentifier(thumbnail);
		if (!thumbnail.filePath) throw new Error("The thumbnail has no file");
		thumbnailRef = { format: thumbnail.format, identifier };
		resources.push({ identifier, filePath: thumbnail.filePath });
	}

	const assertions = [
		{
			label: "c2pa.actions.v2",
			// The edit was made in an editor the tracker does not watch: the
			// placements are recorded, the grading, mixing and effects are not
			// (C2PA 2.5, 16.4.1.3).
			data: { actions, allActionsIncluded: false },
		},
		{ label: STATEMENT_LABEL, data },
		...describedBy({
			title: data.output.publicTitle || data.output.title,
			creatorTool: statement.softwareAgent,
			digitalSourceType: data.output.digitalSourceType,
			authorName: statement.authorName,
			organization: statement.organization,
			identityUrl: statement.identityUrl,
			trainingMiningOptOut,
		}),
	];
	return {
		definition: {
			claim_generator_info: [generatorInfo(generator)],
			title: data.output.title,
			...(thumbnailRef ? { thumbnail: thumbnailRef } : {}),
			assertions,
		},
		ingredients,
		resources,
		statement: data,
	};
}
