// Nested sequences read through (D103): a nest's clips are clips of the
// sequence that uses it, at the times they play there.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	MAX_NEST_DEPTH,
	MAX_NESTED_CLIPS,
	parse,
} from "../../src/timeline/formats/xmeml.js";
import {
	computeBreakdown,
	segmentsFromTimeline,
} from "../../src/timeline/breakdown.js";
import { sourcesFromTimeline } from "../../src/timeline/match.js";
import { fitToFilm } from "../../src/timeline/film-length.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const NESTED = readFileSync(
	path.resolve(here, "../fixtures/timeline/nested.xmeml.xml"),
	"utf8",
);

const t = parse(NESTED);
const track = (kind, index) =>
	t.tracks.find((x) => x.kind === kind && x.index === index);
const byId = new Map(t.tracks.flatMap((x) => x.clips.map((c) => [c.id, c])));
const place = (c) => [c.startFrame, c.endFrame, c.inFrame, c.outFrame];

describe("reading a nested sequence through", () => {
	it("puts a nest's clips on the nest clip's track, top track first, where they play in the edit", () => {
		// Nest A plays from 90 (its start sits in a transition) from its frame 30.
		expect(track("video", 2).clips.map((c) => c.id)).toEqual([
			"p3/a5/b1", // Nest A's V3: Nest B again, by id
			"p3/a3", // Nest A's V2: the camera, then Nest B
			"p3/a4/b1",
			"p3/a1", // Nest A's V1: the still, then the generated clip
			"p3/a2",
		]);
		expect(place(byId.get("p3/a3"))).toEqual([90, 180, 530, 620]); // head trimmed by in 30
		expect(place(byId.get("p3/a1"))).toEqual([90, 220, 107930, 108060]); // end in a transition
		expect(place(byId.get("p3/a2"))).toEqual([210, 400, 0, 190]); // tail trimmed by out 340
	});

	it("reads a nest at another rate, two deep, in seconds", () => {
		// Nest B is 144 frames at 24 fps, placed for 180 frames at 30 fps.
		for (const id of ["p3/a4/b1", "p3/a5/b1"])
			expect(place(byId.get(id))).toEqual([180, 360, 0, 144]);
		expect(byId.get("p3/a4/b1")).toMatchObject({
			name: "camera.mp4",
			sourceKind: "file",
			nestedIn: ["Nest A", "Nest B"],
		});
		expect(byId.get("p3/a3").nestedIn).toEqual(["Nest A"]);
		expect(byId.get("p1").nestedIn).toBeUndefined();
	});

	it("reads a nest used again by id alone, its sound on each channel's track", () => {
		for (const ch of ["p6", "p7"]) {
			const sound = track("audio", ch === "p6" ? 1 : 2).clips;
			expect(sound.map((c) => [c.id, ...place(c)])).toEqual([
				[`${ch}/a6`, 90, 180, 30, 120],
				[`${ch}/a7/b2`, 180, 360, 240, 384],
				[`${ch}/a8`, 260, 360, 0, 100], // its end in a transition
			]);
		}
	});

	it("finds files wherever they are first defined", () => {
		// Defined in the main sequence, used inside the nest.
		expect(byId.get("p3/a3").file).toMatchObject({
			id: "file-cam",
			path: "D:/media/camera.mp4",
		});
		// Defined inside the nest, used outside it.
		expect(byId.get("p2").file).toMatchObject({
			id: "file-gen",
			name: "generated_clip.mp4",
			path: "D:/media/generated_clip.mp4",
		});
		// Defined two deep, used one deep.
		expect(byId.get("p6/a6").file.path).toBe("D:/media/voice.wav");
	});

	it("lists a nest's files as the timeline's sources", () => {
		expect(
			sourcesFromTimeline(t)
				.map((s) => s.path)
				.sort(),
		).toEqual([
			"D:/media/camera.mp4",
			"D:/media/generated_clip.mp4",
			"D:/media/still_wide.png",
			"D:/media/voice.wav",
		]);
	});

	it("leaves a nest the file does not describe, and one that holds itself, as one unknown clip each, with a note", () => {
		expect(byId.get("p4")).toMatchObject({
			sourceKind: "sequence",
			nestedSequenceName: "Lost nest",
			startFrame: 450,
			endFrame: 500,
		});
		// The loop is read once, as far as it goes.
		expect(place(byId.get("p5/c1"))).toEqual([500, 530, 900, 930]);
		expect(byId.get("p5/c2")).toMatchObject({
			sourceKind: "sequence",
			nestedSequenceName: "Loop",
			startFrame: 530,
			endFrame: 560,
		});
		expect(t.notes).toEqual([
			'clip p4 (Lost nest) is the nested sequence "Lost nest", which the file does not describe, so the tracker cannot read the clips in it; it counts as unknown unless it is given a source type',
			'clip c2 (Loop) is the nested sequence "Loop", which contains itself, so the tracker cannot read the clips in it; it counts as unknown unless it is given a source type',
		]);
		const segs = segmentsFromTimeline(t);
		expect(
			segs.filter((s) => s.sourceKind === "sequence").map((s) => s.clipId),
		).toEqual(["p4", "p5/c2"]);
		expect(
			computeBreakdown(segs, { durationFrames: 600, fps: 30 }).counts.nested,
		).toBe(2);
	});

	it("is cut to the film's length like any clip", () => {
		const { timeline } = fitToFilm(t, 10); // 300 frames
		const v2 = timeline.tracks.find((x) => x.kind === "video" && x.index === 2);
		expect(v2.clips.map((c) => [c.id, c.endFrame])).toEqual([
			["p3/a5/b1", 300],
			["p3/a3", 180],
			["p3/a4/b1", 300],
			["p3/a1", 220],
			["p3/a2", 300],
		]);
	});
});

describe("the composition over a nest", () => {
	const CLASS = {
		"camera.mp4": "digitalCapture",
		"voice.wav": "digitalCapture",
		"still_wide.png": "trainedAlgorithmicMedia",
		"generated_clip.mp4": "trainedAlgorithmicMedia",
	};
	const segs = segmentsFromTimeline(t).map((s) => ({
		...s,
		matched: s.sourceKind === "file",
		originClass: CLASS[s.sourceName] ?? null,
	}));
	const { composition } = computeBreakdown(segs, {
		durationFrames: 600,
		fps: 30,
	});
	const lane = (l) =>
		composition[l].intervals.map((iv) => [
			iv.startFrame,
			iv.endFrame,
			iv.state,
			[...iv.positions].sort().join("+"),
			iv.layers.length,
		]);

	it("shows a nest's layers in the picture with the edit's own", () => {
		expect(lane("picture")).toEqual([
			[0, 90, "single", "captured", 1],
			[90, 180, "mixed", "captured+synthetic", 3], // camera, nest's camera, still
			[180, 210, "mixed", "captured+synthetic", 4], // Nest B twice
			[210, 220, "mixed", "captured+synthetic", 5],
			[220, 300, "mixed", "captured+synthetic", 4],
			[300, 360, "mixed", "captured+synthetic", 3],
			[360, 400, "single", "synthetic", 1],
			[400, 450, "single", "synthetic", 1], // the nest's file, used outside it
			[450, 500, "single", "unknown", 1], // the nest the file does not describe
			[500, 530, "single", "captured", 1],
			[530, 560, "single", "unknown", 1], // the loop
			[560, 600, "gap", "", 0],
		]);
	});

	it("hears a nest's sound once, however many channels carry it", () => {
		expect(lane("audio")).toEqual([
			[0, 90, "gap", "", 0],
			[90, 180, "single", "captured", 1],
			[180, 260, "single", "captured", 1],
			[260, 360, "mixed", "captured+synthetic", 2],
			[360, 600, "gap", "", 0],
		]);
	});
});

describe("limits on nests", () => {
	// seq-0 is the edit; seq-k (k >= 1) sits in seq-(k-1); the deepest holds a clip.
	function chain(depth) {
		let inner = `<clipitem id="leaf"><name>deep.mp4</name><start>0</start><end>30</end><in>0</in><out>30</out><file id="f-deep"><name>deep.mp4</name><pathurl>file://localhost/D%3a/media/deep.mp4</pathurl></file></clipitem>`;
		for (let k = depth; k >= 1; k--)
			inner = `<clipitem id="n${k}"><name>Level ${k}</name><start>0</start><end>30</end><in>0</in><out>30</out><sequence id="seq-${k}"><name>Level ${k}</name><rate><timebase>30</timebase></rate><media><video><track>${inner}</track></video></media></sequence></clipitem>`;
		return `<?xml version="1.0"?><xmeml version="4"><sequence id="seq-0"><name>Deep</name><duration>30</duration><rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate><media><video><track>${inner}</track></video></media></sequence></xmeml>`;
	}
	const only = (doc) => doc.tracks[0].clips;

	it(`reads nests ${MAX_NEST_DEPTH} deep, and leaves one deeper as one unknown clip`, () => {
		const deep = parse(chain(MAX_NEST_DEPTH));
		expect(only(deep).map((c) => [c.id, c.sourceKind])).toEqual([
			[
				`${Array.from({ length: MAX_NEST_DEPTH }, (_, i) => `n${i + 1}`).join("/")}/leaf`,
				"file",
			],
		]);
		expect(deep.notes).toEqual([]);

		const deeper = parse(chain(MAX_NEST_DEPTH + 1));
		const [c] = only(deeper);
		expect(c.sourceKind).toBe("sequence");
		expect(c.nestedIn).toHaveLength(MAX_NEST_DEPTH);
		expect(deeper.notes[0]).toMatch(
			new RegExp(`nested more than ${MAX_NEST_DEPTH} deep`),
		);
	});

	it("stops adding clips past its limit, however the nests multiply", () => {
		// 100 uses of a nest that uses another nest 100 times, of 10 clips each:
		// a hundred thousand clips from a few kilobytes.
		const leafClips = Array.from(
			{ length: 10 },
			(_, i) =>
				`<clipitem id="l${i}"><name>x.mp4</name><start>${i}</start><end>${i + 1}</end><in>0</in><out>1</out><file id="f-x"><name>x.mp4</name><pathurl>file://localhost/D%3a/x.mp4</pathurl></file></clipitem>`,
		).join("");
		const leaf = `<sequence id="leaf"><name>Leaf</name><rate><timebase>30</timebase></rate><media><video><track>${leafClips}</track></video></media></sequence>`;
		const uses = (n, step, seqId, def) =>
			Array.from(
				{ length: n },
				(_, i) =>
					`<clipitem id="u${i}"><name>${seqId}</name><start>${i * step}</start><end>${(i + 1) * step}</end><in>0</in><out>${step}</out>${i === 0 ? def : `<sequence id="${seqId}"/>`}</clipitem>`,
			).join("");
		const mid = `<sequence id="mid"><name>Mid</name><rate><timebase>30</timebase></rate><media><video><track>${uses(100, 10, "leaf", leaf)}</track></video></media></sequence>`;
		const doc = `<?xml version="1.0"?><xmeml version="4"><sequence id="top"><name>Top</name><duration>100000</duration><rate><timebase>30</timebase></rate><media><video><track>${uses(100, 1000, "mid", mid)}</track></video></media></sequence></xmeml>`;

		const started = Date.now();
		const wide = parse(doc);
		expect(Date.now() - started).toBeLessThan(5000);
		const clips = only(wide);
		expect(clips.length).toBeGreaterThan(MAX_NESTED_CLIPS / 2);
		expect(clips.length).toBeLessThanOrEqual(MAX_NESTED_CLIPS + 1000);
		expect(clips.some((c) => c.sourceKind === "sequence")).toBe(true);
		expect(wide.notes.join(" ")).toMatch(
			new RegExp(`beyond the ${MAX_NESTED_CLIPS} clips`),
		);
	});
});
