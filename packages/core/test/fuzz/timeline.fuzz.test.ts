// A timeline is a file someone exported, perhaps from a program we have not
// seen. Reading one either refuses it with an error or gives frames that are
// real numbers: a film's composition is worked out from them.

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
	listSequences,
	parseTimeline,
} from "../../src/timeline/formats/index.js";
import { fuzz } from "../helpers/fuzz.ts";

type Timeline = ReturnType<typeof parseTimeline>;

/** The timeline a text holds, or null when it is refused with an error. */
function read(text: string): Timeline | null {
	let timeline: Timeline;
	try {
		listSequences(text);
		timeline = parseTimeline(text);
	} catch (err) {
		// A refusal says why. These say the reader itself went wrong.
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(TypeError);
		expect(err).not.toBeInstanceOf(RangeError);
		expect(err).not.toBeInstanceOf(ReferenceError);
		return null;
	}
	return timeline;
}

function expectSound(timeline: Timeline): void {
	const { sequence, tracks } = timeline;
	expect(sequence.fps).toBeGreaterThan(0);
	expect(Number.isFinite(sequence.fps)).toBe(true);
	expect(Number.isFinite(sequence.durationFrames)).toBe(true);
	for (const track of tracks)
		for (const clip of track.clips) {
			expect(typeof clip.name).toBe("string");
			for (const f of ["startFrame", "endFrame", "inFrame", "outFrame"])
				expect(Number.isFinite(clip[f]), `${f} of ${clip.id}`).toBe(true);
		}
}

const escape = (s: string) =>
	s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const number = fc.oneof(
	{ weight: 5, arbitrary: fc.integer({ min: -1, max: 500 }).map(String) },
	fc.constantFrom("", "0", "-5", "1e999", "NaN", "12.5", "abc"),
);
const tag = (name: string, value: fc.Arbitrary<string>) =>
	fc.option(
		value.map((v) => `<${name}>${v}</${name}>`),
		{ nil: "" },
	);
const join = (...parts: fc.Arbitrary<string>[]) =>
	fc.tuple(...parts).map((p) => p.join(""));
const label = fc.string({ maxLength: 12 }).map(escape);
const rate = tag(
	"rate",
	join(
		tag("timebase", number),
		tag("ntsc", fc.constantFrom("TRUE", "FALSE", "?")),
	),
);
const id = fc.constantFrom("a", "b", "c");

const { sequence } = fc.letrec<{ sequence: string; clip: string }>((tie) => ({
	clip: fc
		.tuple(
			id,
			join(
				tag("name", label),
				tag("start", number),
				tag("end", number),
				tag("in", number),
				tag("out", number),
				rate,
				fc.oneof(
					{ depthSize: "small" },
					fc.constant(""),
					id.map((i) => `<file id="${i}"/>`),
					fc
						.tuple(id, label)
						.map(
							([i, n]) =>
								`<file id="${i}"><name>${n}</name><pathurl>file://localhost/P%3a/${n}%</pathurl></file>`,
						),
					id.map((i) => `<sequence id="${i}"/>`),
					tie("sequence"),
				),
			),
		)
		.map(([i, body]) => `<clipitem id="${i}">${body}</clipitem>`),
	sequence: fc
		.tuple(
			id,
			tag("name", label),
			tag("duration", number),
			rate,
			fc.array(
				join(
					fc.array(tie("clip"), { maxLength: 3 }).map((c) => c.join("")),
					tag("transitionitem", join(tag("start", number), tag("end", number))),
				),
				{ maxLength: 2 },
			),
			fc.constantFrom("video", "audio"),
		)
		.map(
			([i, name, duration, r, tracks, kind]) =>
				`<sequence id="${i}">${name}${duration}${r}<media><${kind}>${tracks
					.map((t) => `<track>${t}</track>`)
					.join("")}</${kind}></media></sequence>`,
		),
}));

const FIXTURES = path.join(import.meta.dirname, "../fixtures/timeline");
const samples = readdirSync(FIXTURES).map((f) =>
	readFileSync(path.join(FIXTURES, f), "utf8"),
);

describe("timelines nobody planned for", () => {
	it("made-up sequences, nested and with odd numbers, give real frames", () => {
		let readable = 0;
		fc.assert(
			fc.property(sequence, (s) => {
				const timeline = read(`<xmeml version="4">${s}</xmeml>`);
				if (!timeline) return;
				readable++;
				expectSound(timeline);
			}),
			fuzz(1500),
		);
		// The test is only worth something while most of its files are read.
		expect(readable).toBeGreaterThan(500);
	});

	it("real exports cut short or overwritten are refused or read, never half-read", () => {
		fc.assert(
			fc.property(
				fc.constantFrom(...samples),
				fc.double({ min: 0, max: 1, noNaN: true }),
				fc.nat(40),
				fc.oneof(fc.string(), fc.constantFrom("<sequence>", "</track>", "<")),
				(xml, where, drop, put) => {
					const at = Math.floor(xml.length * where);
					for (const text of [
						xml.slice(0, at),
						xml.slice(0, at) + put + xml.slice(at + drop),
					]) {
						const timeline = read(text);
						if (timeline) expectSound(timeline);
					}
				},
			),
			fuzz(150),
		);
	});
});
