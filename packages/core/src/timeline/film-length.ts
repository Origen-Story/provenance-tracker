// Pure: a finished edit's timeline cut to the length of its own file (D97).
//
// A timeline file can describe more than the film exported from it: the
// editor parks takes after the end, or exports an In/Out range of a longer
// sequence. Read whole, those clips would go into the composition and the
// signed record as sources of a film they are not in. So, when the edit's
// file has a known length:
//   - the film is taken as the timeline from its start to that length;
//   - a clip that starts at or after the film's end is left out;
//   - a clip that crosses the end is trimmed to it, its source out-point
//     with it;
//   - each is named in a note, in words.
// The timeline's start is taken as the film's start: an xmeml export does not
// record a sequence's In and Out marks, so a film exported from the middle of
// a sequence cannot be placed in it, and the note says how to export one.
// A timeline shorter than the film gets a note and nothing else. A timeline
// within the tolerance of the film's length is left exactly as it was. With
// the film's length unknown the clips stay as they are, with a note in times
// when the sequence declares less than its clips run to.

import { lengthTolerance } from "./sequence-choice.ts";

/** A clip of a parsed timeline (formats/xmeml.js), as far as its length goes. */
export interface FitClip {
	id: string;
	name: string;
	enabled: boolean;
	startFrame: number;
	endFrame: number;
	inFrame: number;
	outFrame: number;
	file?: { name?: string } | null;
	nestedSequenceName?: string;
}

export interface FitTrack<C extends FitClip = FitClip> {
	kind: string;
	index: number;
	clips: C[];
}

/** A parsed timeline, in the shape every timeline format gives. */
export interface FitTimeline<C extends FitClip = FitClip> {
	sequence: {
		fps?: number | null;
		durationFrames?: number | null;
		/** The length the sequence itself declares, when the format records one. */
		declaredFrames?: number | null;
	};
	tracks: FitTrack<C>[];
	notes?: string[];
}

/** One clip the film's length changed: where it sat on the timeline, in seconds. */
export interface CutClip {
	name: string;
	/** "V1", "A2". */
	track: string;
	startSeconds: number;
	endSeconds: number;
}

/** What the film's length did to its timeline. */
export interface FilmFit {
	/** The film's own length, as its file says; null when unknown. */
	filmSeconds: number | null;
	/** How long the timeline runs, to its last clip or its declared length. */
	timelineSeconds: number | null;
	/** Where the composition now stops, when it was cut at the film's end. */
	cutAtSeconds: number | null;
	leftOut: CutClip[];
	trimmed: CutClip[];
	/** The timeline is shorter than the film by more than the tolerance. */
	short: boolean;
	/** In words, for the timeline's notes and the import's answer. */
	notes: string[];
}

/** m:ss.s, as the app shows a time on the timeline. */
export function clockText(seconds: number): string {
	const m = Math.floor(seconds / 60);
	const s = seconds - m * 60;
	return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

const plural = (n: number, word: string): string =>
	`${n} ${word}${n === 1 ? "" : "s"}`;

/** At most this many clips are named in one note; the rest are counted. */
const NAMED = 12;

/**
 * Clips as a person reads them: a video clip and its sound at the same place
 * are one entry with each of their tracks.
 */
function listed(clips: CutClip[]): { count: number; text: string } {
	const groups = new Map<string, { clip: CutClip; tracks: string[] }>();
	for (const c of clips) {
		const key = JSON.stringify([c.name, c.startSeconds, c.endSeconds]);
		const g = groups.get(key);
		if (g) {
			if (!g.tracks.includes(c.track)) g.tracks.push(c.track);
		} else groups.set(key, { clip: c, tracks: [c.track] });
	}
	const all = [...groups.values()];
	const named = all
		.slice(0, NAMED)
		.map(
			(g) =>
				`${g.clip.name || "unnamed clip"} (${g.tracks.join(", ")}, ${clockText(g.clip.startSeconds)}–${clockText(g.clip.endSeconds)})`,
		);
	const more = all.length - named.length;
	return {
		count: all.length,
		text: named.join("; ") + (more > 0 ? `; and ${more} more` : ""),
	};
}

const MIDDLE_PIECE =
	"The tracker takes the film to start where the timeline starts. If the film is a piece from the middle of this sequence (exported between In and Out points), export the XML of a sequence that holds just that piece and import that instead.";

/**
 * Cut a parsed timeline to the length of the film exported from it.
 * @param timeline a parsed timeline (formats/index.js); not changed
 * @param filmSeconds the length of the edit's own file; null when unknown
 * @returns the timeline as the film holds it, and what was done to it
 */
export function fitToFilm<C extends FitClip, T extends FitTimeline<C>>(
	timeline: T,
	filmSeconds: number | null | undefined,
): { timeline: T; fit: FilmFit } {
	const fps = timeline.sequence.fps || null;
	const film = filmSeconds != null && filmSeconds > 0 ? filmSeconds : null;
	const clips = timeline.tracks.flatMap((t) => t.clips);
	const lastEnd = Math.max(0, ...clips.map((c) => c.endFrame));
	const declared = timeline.sequence.durationFrames ?? 0;
	const runs = Math.max(declared, lastEnd);
	const unchanged: FilmFit = {
		filmSeconds: film,
		timelineSeconds: fps ? runs / fps : null,
		cutAtSeconds: null,
		leftOut: [],
		trimmed: [],
		short: false,
		notes: [],
	};
	if (!fps) return { timeline, fit: unchanged };
	if (film === null) {
		// Without the film's length, the timeline runs to its last clip. Say so
		// when the sequence declares less: an editor's Out point before the
		// last clip's end is common, and only the film's length would settle it.
		const marked = timeline.sequence.declaredFrames ?? 0;
		if (!(marked > 0 && lastEnd > marked)) return { timeline, fit: unchanged };
		const notes = [
			`The sequence is marked to end at ${clockText(marked / fps)}, but its clips run to ${clockText(lastEnd / fps)}. The film's own length is not known, so the composition runs to the end of the last clip.`,
		];
		return {
			timeline: { ...timeline, notes: [...(timeline.notes ?? []), ...notes] },
			fit: { ...unchanged, notes },
		};
	}
	const tolerance = lengthTolerance(fps) * fps;
	const end = Math.round(film * fps);

	if (runs <= end + tolerance) {
		if (runs >= end - tolerance) return { timeline, fit: unchanged };
		const notes = [
			`The film runs ${clockText(film)} but its timeline only ${clockText(runs / fps)}: is this the timeline it was exported from?`,
		];
		return {
			timeline: { ...timeline, notes: [...(timeline.notes ?? []), ...notes] },
			fit: { ...unchanged, short: true, notes },
		};
	}

	const leftOut: CutClip[] = [];
	const trimmed: CutClip[] = [];
	const place = (track: FitTrack<C>, c: C): CutClip => ({
		name: c.name || c.file?.name || c.nestedSequenceName || "",
		track: `${track.kind === "video" ? "V" : "A"}${track.index}`,
		startSeconds: c.startFrame / fps,
		endSeconds: c.endFrame / fps,
	});
	const tracks = timeline.tracks.map((track) => ({
		...track,
		clips: track.clips.flatMap((c): C[] => {
			if (c.startFrame >= end) {
				leftOut.push(place(track, c));
				return [];
			}
			if (c.endFrame <= end) return [c];
			trimmed.push(place(track, c));
			// The source loses what the timeline loses, at the clip's own speed.
			const span = c.endFrame - c.startFrame;
			const source = c.outFrame - c.inFrame;
			const outFrame =
				source > 0 && span > 0
					? c.outFrame - Math.round(((c.endFrame - end) * source) / span)
					: c.outFrame;
			return [{ ...c, endFrame: end, outFrame }];
		}),
	}));

	const notes: string[] = [];
	if (leftOut.length) {
		const l = listed(leftOut);
		notes.push(
			`${plural(l.count, "clip")} ${l.count === 1 ? "sits" : "sit"} after the film ends at ${clockText(film)} and ${l.count === 1 ? "is" : "are"} not in it: ${l.text}.`,
		);
	}
	if (trimmed.length) {
		const l = listed(trimmed);
		notes.push(
			`${plural(l.count, "clip")} ${l.count === 1 ? "runs" : "run"} past the film's end at ${clockText(film)} and ${l.count === 1 ? "is" : "are"} cut there: ${l.text}.`,
		);
	}
	if (!leftOut.length && !trimmed.length)
		notes.push(
			`The timeline runs ${clockText(runs / fps)} but the film ends at ${clockText(film)}: the composition stops where the film ends.`,
		);
	// Whole clips after the end can mean the film is a piece from the middle
	// of the sequence. A clip that only runs past the end is the common Out
	// point before a last clip ends, and needs no advice.
	if (leftOut.length) notes.push(MIDDLE_PIECE);

	return {
		timeline: {
			...timeline,
			sequence: { ...timeline.sequence, durationFrames: end },
			tracks,
			notes: [...(timeline.notes ?? []), ...notes],
		} as T,
		fit: {
			...unchanged,
			cutAtSeconds: end / fps,
			leftOut,
			trimmed,
			notes,
		},
	};
}
