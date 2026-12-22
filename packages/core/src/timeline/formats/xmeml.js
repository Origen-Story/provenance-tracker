// Timeline format: xmeml (Final Cut Pro 7 XML). Premiere Pro exports it as
// "Final Cut Pro XML"; DaVinci Resolve exports it too. Decision D2.
//
// Pure: text in, normalised timeline out. The shape is shared by every
// format module (see ./index.js):
//
//   { format, version, sequence: { name, timebase, ntsc, fps, durationFrames,
//     width, height, startTimecode },
//     tracks: [{ kind: 'video'|'audio', index, enabled, locked,
//       clips: [{ id, name, enabled, startFrame, endFrame, inFrame, outFrame,
//         sourceKind: 'file'|'sequence'|'generator', file: { id, name,
//         pathurl, path, durationFrames } | null, linkedClipIds: [],
//         nestedIn?: [nest clip names, outermost first] }] }],
//     notes: [] }
//
// Things learned from a real Premiere 2026 export (test-fixtures/timeline):
// - <file> is defined once, in the project's master-clip list at the top or
//   at first use, and referenced later as <file id="x"/>. A first pass over
//   the whole document collects definitions.
// - Stereo audio is "exploded" into one track per channel; both tracks hold
//   a clipitem for the same file at the same position, joined by <link>.
//   The parser keeps both (it is faithful to the document); the breakdown
//   collapses them.
// - Still images get a huge source duration and in/out offsets around
//   107892; only start/end on the sequence matter for screen time.
// - pathurl is file://localhost/P%3a/... with a percent-encoded drive colon.
// - A clip edge inside a transition is written as -1. The clip plays through
//   the transition, so a -1 start is the start of the transition before it
//   and a -1 end is the end of the transition after it. Without a transition
//   on the track, the edge comes from the clip's length (out - in).
// - The sequence <duration> can be shorter than the clips on it (seen in a
//   Premiere 2026 export whose rendered file ran to the last clip); the
//   duration is the later of the two.
// - A nested sequence is a clipitem holding a <sequence>: in full, with its
//   <media>, where it is first used (or in a bin), and as <sequence id="x"/>
//   wherever it is used again. A video clipitem shows the nest's picture, an
//   audio one its sound (each channel of a stereo nest is its own clipitem,
//   on its own track, as for a file). Files first defined inside a nest are
//   referred to by id outside it. A nest can hold nests of its own.
//
// Nested sequences are read through (D103): a nest's clips become clips of
// the sequence that uses it, on the nest clip's own track, at the times they
// play there (moved by the nest clip's start less its in point, at each
// sequence's own rate, and trimmed to the nest clip's in and out), so they
// take part in the composition and their files are sources like any other.
// A clip inside keeps its own name, and its id is the nest clip's id and its
// own ("clipitem-4/clipitem-9"), unique however often the nest is used. A
// nest whose definition the file does not hold, that contains itself, that
// sits deeper than MAX_NEST_DEPTH or holds no clips at all stays one clip
// of sourceKind "sequence", as every nest was before, with a note.
import { XMLParser } from "fast-xml-parser";

export const id = "xmeml";
export const label = "Final Cut Pro XML (xmeml)";

export function detect(xmlText) {
	return /<xmeml[\s>]/.test(String(xmlText || "").slice(0, 2048));
}

// file://localhost/P%3a/video-provenance-test/assets/a%20b.mp4 -> P:/video-provenance-test/assets/a b.mp4
// file:///Users/me/clip.mov -> /Users/me/clip.mov
export function pathurlToPath(pathurl) {
	if (!pathurl) return "";
	let p = String(pathurl).trim();
	p = p
		.replace(/^file:\/\/localhost\//i, "")
		.replace(/^file:\/\/\//i, "")
		.replace(/^file:\/\//i, "");
	try {
		p = decodeURIComponent(p);
	} catch {
		/* leave as-is */
	}
	if (/^[A-Za-z]:/.test(p)) return p; // Windows drive path
	return p.startsWith("/") ? p : "/" + p;
}

const ARRAY_TAGS = new Set([
	"track",
	"clipitem",
	"file",
	"link",
	"transitionitem",
	"generatoritem",
	"clip",
	"sequence",
	"bin",
	"children",
]);

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "@_",
	parseTagValue: false,
	trimValues: true,
	isArray: (name) => ARRAY_TAGS.has(name),
});

const num = (v, fallback = 0) => {
	if (v == null || v === "") return fallback;
	const n = Number(v);
	return Number.isFinite(n) ? n : fallback;
};
const bool = (v, fallback = true) => {
	if (v == null || v === "") return fallback;
	return String(v).toUpperCase() === "TRUE";
};
const text = (v) =>
	v == null ? "" : typeof v === "object" ? (v["#text"] ?? "") : String(v);
const first = (arr) => (Array.isArray(arr) ? arr[0] : arr);

// Walk the whole tree once and remember every <file> that carries a body.
function collectFileDefs(node, defs) {
	if (!node || typeof node !== "object") return;
	if (Array.isArray(node)) {
		for (const n of node) collectFileDefs(n, defs);
		return;
	}
	for (const [key, val] of Object.entries(node)) {
		if (key === "file") {
			for (const f of Array.isArray(val) ? val : [val]) {
				const fid = f?.["@_id"];
				if (fid && (f.pathurl || f.name) && !defs.has(fid)) {
					const rate = first(f.rate);
					defs.set(fid, {
						id: fid,
						name: text(f.name),
						pathurl: text(f.pathurl),
						path: pathurlToPath(text(f.pathurl)),
						durationFrames: num(f.duration, null),
						timebase: rate ? num(rate.timebase, null) : null,
						ntsc: rate ? bool(rate.ntsc, false) : null,
					});
				}
				collectFileDefs(f, defs);
			}
		} else if (val && typeof val === "object") {
			collectFileDefs(val, defs);
		}
	}
}

// Walk the whole tree once and remember every <sequence> that carries its
// <media>, by id: a nest is defined in full once and referred to by id after.
function collectSequenceDefs(node, defs) {
	if (!node || typeof node !== "object") return;
	if (Array.isArray(node)) {
		for (const n of node) collectSequenceDefs(n, defs);
		return;
	}
	for (const [key, val] of Object.entries(node)) {
		if (key === "sequence") {
			for (const s of Array.isArray(val) ? val : [val]) {
				const sid = s?.["@_id"];
				if (sid && s.media && !defs.has(sid)) defs.set(sid, s);
				collectSequenceDefs(s, defs);
			}
		} else if (val && typeof val === "object") {
			collectSequenceDefs(val, defs);
		}
	}
}

/** How deep nests inside nests are read; one deeper stays a single unknown clip. */
export const MAX_NEST_DEPTH = 8;
/**
 * How many clips nests may add to one timeline in all. A file whose nests
 * would add more (a nest used many times inside a nest used many times) has
 * the rest left as single unknown clips, with a note, rather than read for ever.
 */
export const MAX_NESTED_CLIPS = 50_000;

function rateOf(node, fallback) {
	const rate = first(node?.rate);
	if (!rate) return fallback;
	// No film runs at 0 frames a second, and every time is divided by the rate.
	const stated = num(rate.timebase, 0);
	const timebase = stated > 0 ? stated : fallback.timebase;
	const ntsc = bool(rate.ntsc, fallback.ntsc);
	return { timebase, ntsc, fps: ntsc ? (timebase * 1000) / 1001 : timebase };
}

function parseClip(item, fileDefs, notes) {
	const clip = {
		id: item["@_id"] || "",
		name: text(item.name),
		enabled: bool(item.enabled, true),
		startFrame: num(item.start, 0),
		endFrame: num(item.end, 0),
		inFrame: num(item.in, 0),
		outFrame: num(item.out, 0),
		sourceKind: "file",
		file: null,
		linkedClipIds: [],
	};
	for (const l of item.link || []) {
		const ref = text(l.linkclipref);
		if (ref && ref !== clip.id) clip.linkedClipIds.push(ref);
	}
	const f = first(item.file);
	if (f) {
		const fid = f["@_id"];
		const def = fid ? fileDefs.get(fid) : null;
		if (def)
			clip.file = {
				id: def.id,
				name: def.name,
				pathurl: def.pathurl,
				path: def.path,
				durationFrames: def.durationFrames,
			};
		else if (f.pathurl || f.name)
			clip.file = {
				id: fid || "",
				name: text(f.name),
				pathurl: text(f.pathurl),
				path: pathurlToPath(text(f.pathurl)),
				durationFrames: num(f.duration, null),
			};
		else
			notes.push(
				`clip ${clip.id} (${clip.name}) references file ${fid} which is never defined`,
			);
	} else if (item.sequence) {
		clip.sourceKind = "sequence";
		clip.nestedSequenceName = text(first(item.sequence)?.name);
	} else if (item.mediatype || item.effect) {
		clip.sourceKind = "generator";
	}
	return clip;
}

/**
 * Replace -1 clip edges (an edge inside a transition) with sequence frames.
 * Pure; exported for tests. `transitions` are [{ start, end }] on the same track.
 */
export function resolveTransitionEdges(clips, transitions, notes = []) {
	const ts = transitions.filter((t) => t.start >= 0 && t.end >= t.start);
	const length = (c) =>
		c.outFrame > c.inFrame ? c.outFrame - c.inFrame : null;
	const fromStartTransition = (end) =>
		ts
			.filter((t) => t.start < end && t.end <= end)
			.sort((a, b) => b.end - a.end)[0]?.start;
	const fromEndTransition = (start) =>
		ts
			.filter((t) => t.start >= start && t.end > start)
			.sort((a, b) => a.start - b.start)[0]?.end;
	for (const c of clips) {
		const startOpen = c.startFrame < 0;
		const endOpen = c.endFrame < 0;
		if (!startOpen && !endOpen) continue;
		if (startOpen && !endOpen)
			c.startFrame =
				fromStartTransition(c.endFrame) ??
				(length(c) != null ? c.endFrame - length(c) : -1);
		else if (endOpen && !startOpen)
			c.endFrame =
				fromEndTransition(c.startFrame) ??
				(length(c) != null ? c.startFrame + length(c) : -1);
		else {
			// Both edges in transitions: find the pair whose gap matches the clip's length.
			const len = length(c);
			const pair =
				len == null
					? null
					: ts
							.flatMap((a) =>
								ts.filter((b) => b.start > a.start).map((b) => [a, b]),
							)
							.find(([a, b]) => Math.abs(b.end - a.start - len) <= 1);
			if (pair) {
				c.startFrame = pair[0].start;
				c.endFrame = pair[1].end;
			}
		}
		if (c.startFrame < 0 || c.endFrame < 0) {
			notes.push(
				`clip ${c.id} (${c.name}) has an edge inside a transition that could not be placed; it is left out of screen time`,
			);
			c.startFrame = Math.max(c.startFrame, 0);
			c.endFrame = Math.max(c.endFrame, 0);
			if (c.endFrame <= c.startFrame) c.endFrame = c.startFrame;
		}
	}
	return clips;
}

/**
 * A sequence's tracks of one kind. `ctx` is the document's file and nest
 * definitions, its notes and how many clips nests may still add; `nest` is
 * the rate of the sequence these tracks belong to, the ids of the sequences
 * being read, outermost first, and how deep in nests they are.
 */
function parseTracks(mediaNode, kind, ctx, nest) {
	const tracks = [];
	const list = mediaNode?.track || [];
	list.forEach((t, i) => {
		const clips = [];
		const nests = new Map();
		for (const item of t.clipitem || []) {
			const c = parseClip(item, ctx.fileDefs, ctx.notes);
			if (c.sourceKind === "sequence") nests.set(c, item);
			clips.push(c);
		}
		for (const g of t.generatoritem || []) {
			clips.push({
				...parseClip(g, ctx.fileDefs, ctx.notes),
				sourceKind: "generator",
			});
		}
		const transitions = (t.transitionitem || []).map((x) => ({
			start: num(x.start, -1),
			end: num(x.end, -1),
		}));
		// A nest clip's edges are placed first: its clips are placed from them.
		resolveTransitionEdges(clips, transitions, ctx.notes);
		clips.sort((a, b) => a.startFrame - b.startFrame);
		tracks.push({
			kind,
			index: i + 1,
			enabled: bool(t.enabled, true),
			locked: bool(t.locked, false),
			// A nest's clips sit together where the nest does, top track first.
			clips: clips.flatMap((c) =>
				nests.has(c) ? readNest(c, nests.get(c), kind, ctx, nest) : [c],
			),
		});
	});
	return tracks;
}

/** Whether a sequence holds any clip, picture or sound. */
function holdsClips(seq) {
	const media = first(seq.media);
	return ["video", "audio"].some((k) =>
		(first(media?.[k])?.track || []).some(
			(t) => (t.clipitem || []).length || (t.generatoritem || []).length,
		),
	);
}

/**
 * The clips a nest clip shows, as clips of the sequence it sits in (D103):
 * the nest's tracks of the clip's own kind, read with their own nests, moved
 * to where the nest clip plays and trimmed to its in and out. The nest clip
 * itself, unchanged, when the nest cannot be read through.
 */
function readNest(clip, item, kind, ctx, outer) {
	const ref = first(item.sequence);
	const sid = ref?.["@_id"] || "";
	const def = sid ? ctx.seqDefs.get(sid) : null;
	const name = clip.nestedSequenceName || text(def?.name) || clip.name;
	clip.nestedSequenceName = name;
	const leave = (why) => {
		ctx.notes.push(
			`clip ${clip.id} (${clip.name}) is the nested sequence "${name}", ${why}, so the tracker cannot read the clips in it; it counts as unknown unless it is given a source type`,
		);
		return [clip];
	};
	if (!def) return leave("which the file does not describe");
	if (outer.ids.includes(sid)) return leave("which contains itself");
	if (outer.depth >= MAX_NEST_DEPTH)
		return leave(`nested more than ${MAX_NEST_DEPTH} deep`);
	if (!holdsClips(def)) return leave("which holds no clips");
	if (ctx.room <= 0)
		return leave(
			`beyond the ${MAX_NESTED_CLIPS} clips nests may add to one timeline`,
		);

	const rate = rateOf(def, outer.rate);
	// in and out count the nest's frames at the clip's own rate.
	const clipRate = rateOf(item, rate);
	const fromSeconds = clip.inFrame / clipRate.fps;
	const toSeconds =
		fromSeconds + (clip.endFrame - clip.startFrame) / outer.rate.fps;
	const tracks = parseTracks(first(first(def.media)?.[kind]), kind, ctx, {
		rate,
		ids: [...outer.ids, sid],
		depth: outer.depth + 1,
	});
	// Picture: the nest's top track first, as it is layered. Sound: in order.
	if (kind === "video") tracks.reverse();

	const out = [];
	const heard = new Set();
	for (const track of tracks) {
		for (const c of track.clips) {
			const s0 = c.startFrame / rate.fps;
			const s1 = c.endFrame / rate.fps;
			const a = Math.max(s0, fromSeconds);
			const b = Math.min(s1, toSeconds);
			if (!(b > a)) continue;
			const startFrame = Math.round(
				clip.startFrame + (a - fromSeconds) * outer.rate.fps,
			);
			const endFrame = Math.round(
				clip.startFrame + (b - fromSeconds) * outer.rate.fps,
			);
			if (endFrame <= startFrame) continue;
			// The source loses what the nest clip leaves out, at the clip's speed.
			const span = c.endFrame - c.startFrame;
			const source = c.outFrame - c.inFrame;
			const per = span > 0 && source > 0 ? source / span : 0;
			const inFrame = c.inFrame + Math.round((a - s0) * rate.fps * per);
			const outFrame = c.outFrame - Math.round((s1 - b) * rate.fps * per);
			// A nest's stereo pair heard through one channel of the nest is the
			// same sound twice on this track: kept once.
			if (kind === "audio") {
				const key = `${c.file?.id || c.file?.path || c.name}|${startFrame}|${endFrame}|${inFrame}|${outFrame}|${c.enabled && track.enabled}`;
				if (heard.has(key)) continue;
				heard.add(key);
			}
			out.push({
				...c,
				id: `${clip.id}/${c.id}`,
				enabled: clip.enabled && track.enabled && c.enabled,
				startFrame,
				endFrame,
				inFrame,
				outFrame,
				linkedClipIds: c.linkedClipIds.map((l) => `${clip.id}/${l}`),
				nestedIn: [clip.name, ...(c.nestedIn || [])],
			});
		}
	}
	// Counted where each clip is first placed, so a nest inside a nest is not
	// counted twice.
	ctx.room -= out.filter((c) => c.nestedIn.length === 1).length;
	return out;
}

/**
 * The sequences a file holds as sequences of its own: at the top level, then
 * in a project, then in the project's bins, bin by bin. A sequence nested
 * inside a clip is part of the sequence that uses it, never a choice.
 */
function ownSequences(root) {
	const out = [...(root.sequence || [])];
	const visit = (children) => {
		if (!children) return;
		out.push(...(children.sequence || []));
		for (const b of children.bin || []) visit(first(b.children));
	};
	const projects = Array.isArray(root.project)
		? root.project
		: root.project
			? [root.project]
			: [];
	for (const p of projects) visit(first(p.children));
	return out;
}

function readSequence(seq, doc, notes) {
	const rate = rateOf(seq, { timebase: 30, ntsc: false, fps: 30 });
	const media = first(seq.media);
	const video = first(media?.video);
	const audio = first(media?.audio);
	const vformat = first(first(video?.format)?.samplecharacteristics);
	const tc = first(seq.timecode);

	const ctx = {
		fileDefs: doc.fileDefs,
		seqDefs: doc.seqDefs,
		notes,
		room: MAX_NESTED_CLIPS,
	};
	const own = { rate, ids: seq["@_id"] ? [seq["@_id"]] : [], depth: 0 };
	const tracks = [
		...parseTracks(video, "video", ctx, own),
		...parseTracks(audio, "audio", ctx, own),
	];
	// A nest used in several places says the same thing about each.
	const said = [...new Set(notes)];
	notes.splice(0, notes.length, ...said);
	const declared = num(seq.duration, 0);
	const lastEnd = Math.max(
		0,
		...tracks.flatMap((t) =>
			t.clips.filter((c) => c.enabled).map((c) => c.endFrame),
		),
	);
	// The timeline runs to its last clip. What the sequence declares is kept
	// beside it: fitToFilm (film-length.ts) says, in times, when the two
	// differ and the film's own length cannot settle it.
	return {
		sequence: {
			name: text(seq.name),
			timebase: rate.timebase,
			ntsc: rate.ntsc,
			fps: rate.fps,
			durationFrames: Math.max(declared, lastEnd),
			declaredFrames: declared,
			width: num(vformat?.width, 0),
			height: num(vformat?.height, 0),
			startTimecode: text(tc?.string) || "",
		},
		tracks,
	};
}

function documentOf(xmlText) {
	const doc = parser.parse(xmlText);
	const root = first(doc.xmeml);
	if (!root) throw new Error("not an xmeml document");
	const fileDefs = new Map();
	collectFileDefs(root, fileDefs);
	const seqDefs = new Map();
	collectSequenceDefs(root, seqDefs);
	return { root, fileDefs, seqDefs, list: ownSequences(root) };
}

/**
 * Every sequence the file holds (Phase 8 step 6): a whole-project export
 * holds them all. { index, name, durationFrames, fps, seconds } each, in the
 * order ownSequences finds them; `index` is what parse's `sequence` option takes.
 */
export function sequences(xmlText) {
	return sequencesOf(documentOf(xmlText));
}

function sequencesOf(doc) {
	return doc.list.map((seq, index) => {
		const { sequence } = readSequence(seq, doc, []);
		return {
			index,
			name: sequence.name,
			durationFrames: sequence.durationFrames,
			fps: sequence.fps,
			seconds: sequence.fps ? sequence.durationFrames / sequence.fps : null,
		};
	});
}

/**
 * Parse one sequence of the file: the one `opts.sequence` names by its index
 * in sequences(), or the first. Choosing among several is the caller's
 * (timeline/sequence-choice.ts), so a whole-project export is never read as
 * whichever sequence happens to come first without saying so.
 */
export function parse(xmlText, opts = {}) {
	return parseOf(documentOf(xmlText), opts);
}

/**
 * The file read once, for listing its sequences and then parsing the one
 * chosen: an import does both, and a whole-project export can be tens of
 * megabytes of XML.
 */
export function open(xmlText) {
	const doc = documentOf(xmlText);
	return {
		sequences: () => sequencesOf(doc),
		parse: (opts = {}) => parseOf(doc, opts),
	};
}

function parseOf(doc, opts) {
	const { root, list } = doc;
	const version = root["@_version"] || "";
	const notes = [];
	if (!list.length) throw new Error("xmeml: no <sequence> found");
	const index = opts.sequence ?? 0;
	const seq = list[index];
	if (!seq)
		throw new Error(
			`xmeml: there is no sequence ${index}; the file holds ${list.length}`,
		);
	const { sequence, tracks } = readSequence(seq, doc, notes);
	return { format: id, version, sequence, tracks, notes };
}
