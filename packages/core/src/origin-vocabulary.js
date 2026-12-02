// Origin vocabulary (decision D11), shared by the server and the client.
// Pure data and functions, no imports.
//
// An asset's origin class is an IPTC Digital Source Type code, the same term
// a C2PA manifest carries as `digitalSourceType`, so nothing is translated
// when a file is read or signed. `unknown` is the tracker's own value for "no
// claim". See docs/vocabulary.md for the definitions.
//
// Two facts are attributes of an asset, not classes:
//   signed by      who vouches for the file (device, tool, creator, nobody)
//   ai_assisted    an AI model wrote the instructions (code, a design file)
//                  and an ordinary program made the pixels; shown as
//                  "instructions written by AI"
//
// The origin spectrum measures one thing: generative AI in what you see or
// hear (D88). Colour follows an asset's place on it, its origin, not its
// class; several classes share a position. The position ids are stable,
// because published exports and signed statements carry them: `assisted` is
// shown as Enhanced, `hybrid` as Hybrid and `synthetic` as Generative AI.

export const IPTC_BASE = "http://cv.iptc.org/newscodes/digitalsourcetype/";

// Spectrum positions, in legend order.
export const POSITIONS = [
	{
		id: "captured",
		label: "Captured",
		long: "Captured from real life",
		desc: "Recorded from real life by a camera, a microphone or a scanner, and edited, if at all, without generative AI.",
	},
	{
		id: "digital",
		label: "Digital, no generative AI",
		long: "Digital, no generative AI",
		desc: "Made on a computer without a generative model: titles, graphics, screen recordings, charts.",
	},
	{
		id: "assisted",
		label: "Enhanced",
		long: "Enhanced by an algorithm",
		desc: "Sharpened, denoised, upscaled or restored by an algorithm without changing what it shows. A model that invents detail makes it a generative edit, which is Hybrid.",
	},
	{
		id: "hybrid",
		label: "Hybrid",
		long: "Hybrid: human and generative AI",
		desc: "Human and generative-AI work in one asset: a composite with an AI-generated piece, a generative edit, or graphics whose code an AI wrote.",
	},
	{
		id: "synthetic",
		label: "Generative AI",
		long: "Made by generative AI",
		desc: "Made by a generative model.",
	},
	{
		id: "unknown",
		label: "Unknown",
		long: "Not known yet",
		desc: "Nothing reliable says whether generative AI is in it.",
	},
];

// Every accepted class. `picker` marks the short list offered first; the rest
// are stored when a file declares them and offered under "More terms".
// `retired` codes are read from old files and normalised to their successor.
export const ORIGIN_CLASS_DEFS = [
	{
		code: "digitalCapture",
		label: "Captured",
		short: "Captured",
		position: "captured",
		picker: true,
		desc: "Recorded from real life by a camera or microphone.",
	},
	{
		code: "computationalCapture",
		label: "Captured (multi-frame)",
		short: "Captured",
		position: "captured",
		desc: "A capture the device merged from several frames, as phone HDR does. No generative model.",
	},
	{
		code: "print",
		label: "Scanned",
		short: "Scanned",
		position: "captured",
		picker: true,
		desc: "Digitised from a print or other physical original.",
	},
	{
		code: "negativeFilm",
		label: "Scanned from a negative",
		short: "Scanned",
		position: "captured",
		desc: "Digitised from a film negative.",
	},
	{
		code: "positiveFilm",
		label: "Scanned from a transparency",
		short: "Scanned",
		position: "captured",
		desc: "Digitised from a slide or other positive transparency.",
	},
	{
		code: "compositeCapture",
		label: "Composite, camera only",
		short: "Composite, camera",
		position: "captured",
		picker: true,
		desc: "Several pieces put together, every one a real capture.",
	},
	{
		code: "humanEdits",
		label: "Human-edited",
		short: "Human-edited",
		position: "captured",
		desc: "Corrected or improved by a person with non-generative tools.",
	},
	{
		code: "algorithmicallyEnhanced",
		label: "Enhanced",
		short: "Enhanced",
		position: "assisted",
		picker: true,
		desc: "Sharpened, denoised, upscaled or restored by an algorithm without changing what it shows. One that invents detail with a generative model is an edit with generative AI.",
	},
	{
		code: "compositeWithTrainedAlgorithmicMedia",
		label: "Edited with generative AI",
		short: "Gen-AI edit",
		position: "hybrid",
		picker: true,
		desc: "One asset changed by a generative model: generative fill, a replaced background.",
	},
	{
		code: "compositeSynthetic",
		label: "Composite with AI",
		short: "Composite + AI",
		position: "hybrid",
		picker: true,
		desc: "Several pieces put together, at least one of them AI-generated.",
	},
	{
		code: "composite",
		label: "Composite",
		short: "Composite",
		position: "unknown",
		desc: "Several pieces put together; nothing says whether any is AI-generated.",
	},
	{
		code: "trainedAlgorithmicMedia",
		label: "AI-generated",
		short: "AI-generated",
		position: "synthetic",
		picker: true,
		desc: "Made by a generative model from a prompt or reference.",
	},
	{
		code: "algorithmicMedia",
		label: "Rendered from code",
		short: "Rendered",
		position: "digital",
		picker: true,
		desc: "Drawn by a program from code or a formula, with no trained model making the pixels.",
	},
	{
		code: "digitalCreation",
		label: "Human-made",
		short: "Human-made",
		position: "digital",
		picker: true,
		desc: "Made by a person with ordinary software: a title, a logo, music composed in an editor.",
	},
	{
		code: "screenCapture",
		label: "Screen capture",
		short: "Screen capture",
		position: "digital",
		picker: true,
		desc: "A recording or still of a computer or phone screen.",
	},
	{
		code: "virtualRecording",
		label: "Virtual event recording",
		short: "Call recording",
		position: "unknown",
		picker: true,
		desc: "A recording of a video call, webinar or stream. IPTC allows generative AI in one, so its origin is unknown until a person says.",
	},
	{
		code: "dataDrivenMedia",
		label: "Data-driven",
		short: "Data-driven",
		position: "digital",
		desc: "A chart, map or other picture of data, made by programming.",
	},
	{
		code: "unknown",
		label: "Unknown",
		short: "Unknown",
		position: "unknown",
		picker: true,
		desc: "No reliable signal yet; set it by hand.",
	},
];

export const RETIRED_SOURCE_TYPES = {
	minorHumanEdits: "humanEdits",
	digitalArt: "digitalCreation",
	softwareImage: "algorithmicMedia",
};

// C2PA's own source types (http://c2pa.org/digitalsourcetype/...). Not
// classes: `empty` is a blank canvas, read as a signal by the classifier.
export const C2PA_SOURCE_TYPES = ["empty", "trainedAlgorithmicData"];

export const ORIGIN_CLASSES = ORIGIN_CLASS_DEFS.map((c) => c.code);
// "unverified" is not a signer: the file's credentials name one, and the
// signature did not verify (D67). The catalog keeps the name, since it is
// what the file says; a signed statement and a public record carry it as
// unverified, and nothing words it as who signed.
export const UNVERIFIED_SIGNER = "unverified";
export const SIGNED_BY = ["", "device", "tool", "creator", UNVERIFIED_SIGNER];
export const SIGNED_BY_LABELS = {
	device: "the capture device",
	tool: "the tool that made it",
	creator: "the creator, at ingest",
};

const BY_CODE = new Map(ORIGIN_CLASS_DEFS.map((c) => [c.code, c]));
const POSITION_BY_ID = new Map(POSITIONS.map((p) => [p.id, p]));

export function originClassDef(code) {
	return BY_CODE.get(code) || BY_CODE.get("unknown");
}

export function positionDef(id) {
	return POSITION_BY_ID.get(id) || POSITION_BY_ID.get("unknown");
}

/**
 * Turn anything a file may carry (a full IPTC or C2PA URI, a bare code, a
 * retired code, different capitalisation) into an accepted class code, the
 * string `empty` for C2PA's blank canvas, or null when it is not a source type.
 */
export function normalizeSourceType(value) {
	const tail = String(value || "")
		.trim()
		.split(/[/#]/)
		.pop();
	if (!tail) return null;
	const lower = tail.toLowerCase();
	if (lower === "empty") return "empty";
	for (const [old, now] of Object.entries(RETIRED_SOURCE_TYPES))
		if (old.toLowerCase() === lower) return now;
	for (const c of ORIGIN_CLASS_DEFS)
		if (c.code !== "unknown" && c.code.toLowerCase() === lower) return c.code;
	return null;
}

// The IPTC URI to write into a manifest for a class; null for `unknown`.
export function sourceTypeUri(code) {
	return BY_CODE.has(code) && code !== "unknown" ? `${IPTC_BASE}${code}` : null;
}

const C2PA_SOURCE_TYPE_BASE = "http://c2pa.org/digitalsourcetype/";

/**
 * A source type address as a record may carry it, or null: a term of the
 * IPTC digital source type vocabulary, or one of C2PA's own. A stored value
 * is text from a catalog, which may be someone else's; a page turns this
 * field into a link, so anything else is left out.
 */
export function knownSourceTypeUri(value) {
	if (typeof value !== "string") return null;
	if (
		value.startsWith(IPTC_BASE) &&
		/^[A-Za-z]{1,64}$/.test(value.slice(IPTC_BASE.length))
	)
		return value;
	return value.startsWith(C2PA_SOURCE_TYPE_BASE) &&
		C2PA_SOURCE_TYPES.includes(value.slice(C2PA_SOURCE_TYPE_BASE.length))
		? value
		: null;
}

/**
 * Where an asset sits on the spectrum, its origin. The ai_assisted flag
 * moves digital work to Hybrid: no generative model drew the pixels, but one
 * wrote the instructions that decided them (D88). It changes nothing else,
 * because a capture or a generated clip is already placed by what it is.
 */
export function spectrumPosition(code, { aiAssisted = false } = {}) {
	const position = originClassDef(code).position;
	return position === "digital" && aiAssisted ? "hybrid" : position;
}

/**
 * The class of a finished edit, from the spectrum positions of what is in it:
 * anything generated or hybrid makes it a composite with AI, all captures a
 * camera-only composite, and otherwise the mix is left unqualified: IPTC has
 * no term for a mix without generative AI that is not all captures.
 */
export function compositeClassFor(positions) {
	const set = new Set((positions || []).filter(Boolean));
	if (set.size === 0) return "composite";
	if (set.has("synthetic") || set.has("hybrid")) return "compositeSynthetic";
	if ([...set].every((p) => p === "captured")) return "compositeCapture";
	return "composite";
}

/**
 * The origin of a finished edit, from what is in it (D88). Its class alone
 * cannot say: IPTC's `composite` may or may not hold generative AI, but the
 * tracker knows its pieces. Any generated or hybrid piece makes it Hybrid;
 * a piece of unknown origin leaves it Unknown; otherwise it is the furthest
 * position among its pieces: Captured, Digital or Enhanced.
 */
export function compositePosition(positions) {
	const set = new Set((positions || []).filter(Boolean));
	if (set.has("synthetic") || set.has("hybrid")) return "hybrid";
	if (set.size === 0 || set.has("unknown")) return "unknown";
	if (set.has("assisted")) return "assisted";
	if (set.has("digital")) return "digital";
	return "captured";
}

/** What the ai_assisted flag is called where an asset's origin is shown. */
export const AI_ASSISTED_LABEL = "instructions written by AI";

// Label for a class as shown on a badge, with its attributes.
export function describeOrigin({ originClass, aiAssisted = false } = {}) {
	const def = originClassDef(originClass);
	return aiAssisted && def.position === "digital"
		? `${def.label}, ${AI_ASSISTED_LABEL}`
		: def.label;
}

// Values of the vocabulary before D11, for the one-off data migration and
// for reading rows or exports written before it.
export const LEGACY_CLASS_MAP = {
	captured_signed: "digitalCapture",
	captured: "digitalCapture",
	archival: "print",
	archival_enhanced: "algorithmicallyEnhanced",
	generated: "trainedAlgorithmicMedia",
	composited: "composite",
	unknown: "unknown",
};
