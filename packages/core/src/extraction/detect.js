import { parsers } from "./parsers/index.js";

// ExifTool gives a number for text that looks like one ("Software: 2024"), and
// a list for a tag that appears more than once (two creators). The parsers
// treat these as text, so they are made text here, once, for all of them:
// a parser that failed on one file would stop the whole project's
// classification.
const TEXT_TAGS = [
	"Artist",
	"Copyright",
	"Creator",
	"CreatorTool",
	"Description",
	"FileName",
	"HistorySoftwareAgent",
	"ImageDescription",
	"Software",
	"UserComment",
	"XMP:Creator",
	"XMP:Description",
	"XMP:Rights",
	"XMP:Software",
	"XMP:Title",
];
const SIZE_TAGS = [
	"ExifImageHeight",
	"ExifImageWidth",
	"ImageHeight",
	"ImageWidth",
	"SourceImageHeight",
	"SourceImageWidth",
];

function asText(value) {
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean")
		return String(value);
	if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(", ");
	return ""; // a structure, or nothing
}

function asSize(value) {
	const n =
		typeof value === "number" || typeof value === "string" ? Number(value) : 0;
	return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The tags as the parsers read them: text as text, sizes as numbers. */
function readable(exifTags) {
	const tags = { ...exifTags };
	for (const k of TEXT_TAGS) if (k in tags) tags[k] = asText(tags[k]);
	for (const k of SIZE_TAGS) if (k in tags) tags[k] = asSize(tags[k]);
	return tags;
}

// Walk the registered parsers in priority order; first detect() match wins.
// Falls back to a generic EXIF-only shape so callers always get the same fields.
//
// Returns `coverage` as a 0–100 integer reflecting how many of the parser's
// declared `coreFields` got populated. Low coverage on a recognized platform
// usually means the source format drifted and the parser needs updating —
// novelty detection uses this plus `platform === 'unknown'` to flag for review.
//
// Exported so re-extraction can replay it against stored raw metadata without
// re-reading the file from disk — the key property that lets parser updates
// flow back to previously-imported assets.
export function detectAndParse(rawTags, chunks) {
	const exifTags = readable(rawTags);
	for (const p of parsers) {
		if (p.detect(exifTags, chunks)) {
			const data = p.parse(exifTags, chunks);
			return { platform: p.id, coverage: computeCoverage(p, data), data };
		}
	}
	return {
		platform: "unknown",
		coverage: 0,
		data: {
			platform: "unknown",
			prompt: exifTags?.Description || exifTags?.ImageDescription || "",
			negativePrompt: "",
			modelName: exifTags?.Software || "",
			modelVersion: "",
			seed: "",
			width: exifTags?.ImageWidth || exifTags?.ExifImageWidth || 0,
			height: exifTags?.ImageHeight || exifTags?.ExifImageHeight || 0,
			otherParams: {},
		},
	};
}

function computeCoverage(parser, data) {
	const fields = parser.coreFields || [];
	if (fields.length === 0) return 100;
	const populated = fields.filter((f) => {
		const v = data?.[f];
		return v !== undefined && v !== null && v !== "" && v !== 0;
	}).length;
	return Math.round((populated / fields.length) * 100);
}
