// How the new pages name the catalog's values. The values themselves come
// from packages/core (catalog/edits.ts, origin-vocabulary.js).

import {
	ORIGIN_CLASS_DEFS,
	POSITIONS,
} from "@provenancetracker/core/origin-vocabulary.js";
import {
	SIGNATURE_SHOWS,
	statusLabel,
} from "@provenancetracker/core/manifest/verify.js";

/** How a status reads: sound, sound with something to note, or a problem. */
export type Tone = "good" | "caution" | "bad";

export const positionLabel = (id: string) =>
	(POSITIONS as Array<{ id: string; label: string }>).find((p) => p.id === id)
		?.label ?? id;

/** Every source type, grouped by its place on the spectrum, for a picker. */
export const CLASS_OPTIONS = (
	ORIGIN_CLASS_DEFS as Array<{ code: string; label: string; position: string }>
).map((c) => ({
	value: c.code,
	label: c.code === "unknown" ? "Not set yet" : c.label,
	group: positionLabel(c.position),
}));

export const KIND_LABEL: Record<string, string> = {
	produced: "Recorded or made",
	archival: "Archival",
	generated: "AI-generated",
	unsorted: "Not sorted yet",
	sidecar: "Sidecar file",
};

/** The kinds a person may give an asset, in the order the picker offers them. */
export const KINDS = [
	"unsorted",
	"produced",
	"archival",
	"generated",
	"sidecar",
];

/** A link as read from this asset's side. */
export const LINK_LABEL: Record<string, { parent: string; child: string }> = {
	ingredient: { parent: "Is an ingredient of", child: "Is made with" },
	derived_from: {
		parent: "Has an enhanced copy",
		child: "Is an enhanced copy of",
	},
	output_of: { parent: "Used in the edit", child: "Is an edit that used" },
	sidecar_of: { parent: "Has the sidecar", child: "Is the sidecar of" },
	thumbnail_of: { parent: "Has the thumbnail", child: "Is the thumbnail of" },
	started_from: {
		parent: "A later edit started from it",
		child: "Started from the edit",
	},
};

export const LINK_TYPES = ["ingredient", "derived_from", "output_of"];

const IMAGE = /\.(jpe?g|png|gif|webp|avif|bmp|tiff?|heic|svg)$/i;
const VIDEO = /\.(mp4|m4v|mov|webm|mkv|avi|mxf)$/i;
const AUDIO = /\.(wav|mp3|m4a|aac|flac|ogg|opus|aiff?)$/i;

/** What kind of preview a file can have, from its name. */
export function mediaKind(
	path: string | undefined,
): "image" | "video" | "audio" | null {
	if (!path) return null;
	if (IMAGE.test(path)) return "image";
	if (VIDEO.test(path)) return "video";
	if (AUDIO.test(path)) return "audio";
	return null;
}

export function bytes(n: number): string {
	if (n < 1024) return `${n} B`;
	const units = ["KB", "MB", "GB", "TB"];
	let v = n / 1024;
	let i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

/**
 * How a signed copy read back, in the core's own words (manifest/verify.js,
 * D106): "unchanged since signing" only when its reading said so.
 */
export function signedStatus(s: {
	status: string;
	contentMatches: boolean;
}): string {
	return s.status ? statusLabel(s.status, s.contentMatches) : "not read back";
}

/**
 * The tone a signature's status is shown in (D106): good only when a list
 * vouches for the signer; caution when the signature holds but nobody vouched
 * for who made it; bad when it does not hold.
 */
export function signatureTone(status: string): Tone {
	if (status === "valid" || status === "trusted") return "good";
	if (status === "unrecognised_issuer") return "caution";
	return "bad";
}

export { SIGNATURE_SHOWS };

/** What signed a copy, in words: the engine recorded on its signature (D53). */
export function engineLabel(engine: string, version: string): string {
	const name =
		engine === "c2pa-node"
			? "the C2PA library"
			: engine === "c2patool"
				? "c2patool"
				: engine || "an unrecorded engine";
	return version ? `${name} ${version}` : name;
}

/**
 * How a creator's identity reads (D55), apart from the claim's verdict: one
 * wording everywhere, the public page's included (D106).
 */
export const IDENTITY_STATUS: Record<string, string> = {
	trusted: "verified",
	unrecognised_issuer: "self-declared, not verified",
	not_checked: "not checked",
	invalid: "did not validate",
};

/**
 * A status label set inside a sentence: only its first letter lowered, so a
 * name in it keeps its capitals ("valid, on the C2PA trust list").
 */
export function midSentence(label: string): string {
	return label.charAt(0).toLowerCase() + label.slice(1);
}
