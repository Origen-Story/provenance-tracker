// A timeline cut to the length of the film exported from it (D97), on a
// committed fixture: two shots inside the film, one crossing its end, and
// two clips parked after it.

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { computeBreakdown } from "../../src/timeline/breakdown.js";
import { segmentsFromTimeline } from "../../src/timeline/breakdown.js";
import {
	clockText,
	fitToFilm,
	type FitClip,
	type FitTimeline,
} from "../../src/timeline/film-length.ts";
import { parseTimeline } from "../../src/timeline/formats/index.js";

const FIXTURE = readFileSync(
	path.join(
		import.meta.dirname,
		"..",
		"fixtures",
		"timeline",
		"film-length.xmeml.xml",
	),
	"utf8",
);
const parsed = () => parseTimeline(FIXTURE) as FitTimeline;
const placed = (t: FitTimeline) =>
	t.tracks.flatMap((tr) =>
		tr.clips.map(
			(c) =>
				`${tr.kind === "video" ? "V" : "A"}${tr.index} ${c.name} ${c.startFrame}-${c.endFrame} in ${c.inFrame} out ${c.outFrame}`,
		),
	);

describe("the fixture as the parser reads it", () => {
	it("runs past its declared length to its last clip, and keeps what it declares", () => {
		const t = parsed();
		expect(t.sequence.durationFrames).toBe(500);
		expect(t.sequence.declaredFrames).toBe(250);
		expect(t.notes).toEqual([]);
	});
});

describe("fitToFilm (D97)", () => {
	it("leaves out the clips after the film's end and trims the one crossing it", () => {
		const { timeline, fit } = fitToFilm(parsed(), 10);
		expect(timeline.sequence.durationFrames).toBe(250);
		expect(placed(timeline)).toEqual([
			"V1 Shot A.mov 0-100 in 0 out 100",
			"V1 Shot B.mov 100-200 in 25 out 125",
			// 25 frames past the end: the source loses the same 25.
			"V1 Shot C.mov 200-250 in 50 out 100",
			"A1 Shot A.mov 0-100 in 0 out 100",
			"A2 Shot A.mov 0-100 in 0 out 100",
		]);
		expect(fit).toMatchObject({
			filmSeconds: 10,
			timelineSeconds: 20,
			cutAtSeconds: 10,
			short: false,
		});
		expect(fit.leftOut.map((c) => `${c.track} ${c.name}`)).toEqual([
			"V2 Parked take.mov",
			"V2 Screen recording.mov",
			"A1 Parked take.mov",
			"A2 Parked take.mov",
		]);
		expect(fit.trimmed).toEqual([
			{ name: "Shot C.mov", track: "V1", startSeconds: 8, endSeconds: 11 },
		]);
	});

	it("names what it left out and trimmed in words, a clip and its sound as one", () => {
		const { timeline, fit } = fitToFilm(parsed(), 10);
		expect(fit.notes).toEqual([
			"2 clips sit after the film ends at 0:10.0 and are not in it: Parked take.mov (V2, A1, A2, 0:12.0–0:16.0); Screen recording.mov (V2, 0:18.0–0:20.0).",
			"1 clip runs past the film's end at 0:10.0 and is cut there: Shot C.mov (V1, 0:08.0–0:11.0).",
			expect.stringMatching(
				/takes the film to start where the timeline starts.*In and Out points.*export the XML of a sequence that holds just that piece/,
			),
		]);
		// Kept with the timeline; the declared length goes unsaid, since the film's settles it.
		expect(timeline.notes).toEqual(fit.notes);
	});

	it("keeps the parked clips out of the composition", () => {
		const { timeline } = fitToFilm(parsed(), 10);
		const b = computeBreakdown(segmentsFromTimeline(timeline), {
			durationFrames: timeline.sequence.durationFrames,
			fps: 25,
		});
		expect(b.durationSeconds).toBe(10);
		expect(b.counts.segments).toBe(5);
		expect(b.primary.gap.frames).toBe(0);
	});

	it("does not change the timeline it is given", () => {
		const t = parsed();
		const before = JSON.stringify(t);
		fitToFilm(t, 10);
		expect(JSON.stringify(t)).toBe(before);
	});

	it("says so when the timeline is shorter than the film, and changes nothing", () => {
		const t = parsed();
		const { timeline, fit } = fitToFilm(t, 30);
		expect(placed(timeline)).toEqual(placed(t));
		expect(timeline.sequence.durationFrames).toBe(500);
		expect(fit).toMatchObject({ short: true, leftOut: [], trimmed: [] });
		expect(fit.notes).toEqual([
			"The film runs 0:30.0 but its timeline only 0:20.0: is this the timeline it was exported from?",
		]);
		expect(timeline.notes?.at(-1)).toBe(fit.notes[0]);
	});

	it("leaves a timeline within the tolerance of the film's length as it is", () => {
		const t = parsed();
		for (const seconds of [20, 20.4, 19.6]) {
			const { timeline, fit } = fitToFilm(t, seconds);
			expect(timeline, `${seconds}`).toBe(t);
			expect(fit.notes, `${seconds}`).toEqual([]);
		}
		// Half a second past is past the tolerance.
		expect(fitToFilm(t, 19.4).fit.trimmed).toHaveLength(1);
	});

	it("keeps every clip when the film's length is unknown, and says in times where the sequence was marked to end", () => {
		const t = parsed();
		const note =
			"The sequence is marked to end at 0:10.0, but its clips run to 0:20.0. The film's own length is not known, so the composition runs to the end of the last clip.";
		for (const seconds of [null, undefined, 0]) {
			const { timeline, fit } = fitToFilm(t, seconds);
			expect(placed(timeline)).toEqual(placed(t));
			expect(timeline.sequence).toBe(t.sequence);
			expect(timeline.notes).toEqual([note]);
			expect(fit).toEqual({
				filmSeconds: null,
				timelineSeconds: 20,
				cutAtSeconds: null,
				leftOut: [],
				trimmed: [],
				short: false,
				notes: [note],
			});
		}
	});

	it("says nothing of the declared length when the film's own length agrees with the clips", () => {
		// The film ends within the tolerance of the last clip's end: an Out point
		// just before the last clip ends, as on a real cut.
		const { timeline, fit } = fitToFilm(parsed(), 19.6);
		expect(fit.notes).toEqual([]);
		expect(timeline.notes).toEqual([]);
	});
});

describe("fitToFilm on made-up timelines", () => {
	const clip = (
		name: string,
		startFrame: number,
		endFrame: number,
		inFrame = 0,
		outFrame = endFrame - startFrame,
	): FitClip => ({
		id: name,
		name,
		enabled: true,
		startFrame,
		endFrame,
		inFrame,
		outFrame,
	});
	const one = (clips: FitClip[], durationFrames: number): FitTimeline => ({
		sequence: { fps: 25, durationFrames },
		tracks: [{ kind: "video", index: 1, clips }],
		notes: [],
	});

	it("trims a clip's source at the clip's own speed", () => {
		// Played at double speed: 100 timeline frames show 200 source frames.
		const { timeline } = fitToFilm(one([clip("fast", 0, 100, 0, 200)], 100), 2);
		expect(timeline.tracks[0].clips[0]).toMatchObject({
			endFrame: 50,
			outFrame: 100,
		});
	});

	it("names a clip cut at the film's end without advice on middle pieces, when nothing sits after it", () => {
		// An Out point a second before the last clip ends: common at a film's tail.
		const { fit } = fitToFilm(
			one([clip("a", 0, 200), clip("tail", 200, 275)], 275),
			10,
		);
		expect(fit.trimmed.map((c) => c.name)).toEqual(["tail"]);
		expect(fit.notes).toEqual([
			"1 clip runs past the film's end at 0:10.0 and is cut there: tail (V1, 0:08.0–0:11.0).",
		]);
	});

	it("says the composition stops at the film's end when only the declared length runs past it", () => {
		const { timeline, fit } = fitToFilm(one([clip("a", 0, 250)], 500), 10);
		expect(timeline.sequence.durationFrames).toBe(250);
		expect(fit.notes[0]).toBe(
			"The timeline runs 0:20.0 but the film ends at 0:10.0: the composition stops where the film ends.",
		);
	});

	it("names twelve clips and counts the rest", () => {
		const parked = Array.from({ length: 15 }, (_, i) =>
			clip(`take ${i + 1}`, 300 + i * 10, 305 + i * 10),
		);
		const { fit } = fitToFilm(one([clip("a", 0, 250), ...parked], 250), 10);
		expect(fit.notes[0]).toMatch(/^15 clips sit after the film ends/);
		expect(fit.notes[0]).toMatch(/take 12 \(V1, [^)]*\); and 3 more\.$/);
	});

	it("writes times as the app does", () => {
		expect(clockText(152.9)).toBe("2:32.9");
		expect(clockText(5)).toBe("0:05.0");
		expect(clockText(3725.25)).toBe("62:05.3");
	});
});
