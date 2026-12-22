// What a file says about itself was written by someone else. Whatever it
// holds, reading it must give an answer: one odd file must not stop the
// classification of a whole project.

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { crc32, deflateSync } from "node:zlib";
import { detectAndParse } from "../../src/extraction/detect.js";
import { parseITxt, pngTextChunks } from "../../src/extraction/png-text.ts";
import { proposeOriginClass } from "../../src/origin/classify.js";
import { probeVideoTags } from "../../src/extraction/video-probe.js";
import { fuzz } from "../helpers/fuzz.ts";

const words = fc.constantFrom(
	"Midjourney",
	"freepik",
	"Pikaso",
	"Topaz Gigapixel 8.4",
	"Enhanced using prob-4; mode: auto; sharpen at 0. Changed resolution to 10x20",
	"a pier at dusk --v 6 --ar 16:9 --seed 12 --s 50",
	"ElevenLabs",
	"Adobe Firefly",
	"Adobe_Firefly",
	"photo-gigapixel-redefine-2x.png",
	"ElevenLabs_rain.mp3",
);

// ExifTool gives a number for text that looks like one, a list for a tag
// that appears more than once, and an object for a structure.
const tagValue = fc.oneof(
	{ weight: 4, arbitrary: words },
	fc.string(),
	fc.integer(),
	fc.double(),
	fc.boolean(),
	fc.constant(null),
	fc.array(fc.oneof(words, fc.string(), fc.integer()), { maxLength: 3 }),
	fc.record(
		{
			name: fc.oneof(words, fc.integer()),
			softwareAgent: fc.oneof(words, fc.constant({ name: "Adobe Firefly" })),
			action: fc.string(),
			parameters: fc.dictionary(
				fc.oneof(
					fc.constantFrom(
						"com.adobe.firefly.version",
						"com.adobe.firefly.operation",
					),
					fc.string(),
				),
				fc.jsonValue(),
			),
		},
		{ requiredKeys: [], noNullPrototype: true },
	),
);

const TAGS = [
	"Actions",
	"Artist",
	"Author",
	"Claim_generator",
	"Claim_generator_info",
	"Copyright",
	"Creator",
	"CreatorTool",
	"Credit",
	"Description",
	"DigitalSourceType",
	"Duration",
	"ExifImageHeight",
	"ExifImageWidth",
	"FileName",
	"HistorySoftwareAgent",
	"ImageDescription",
	"ImageHeight",
	"ImageWidth",
	"Software",
	"SourceImageHeight",
	"SourceImageWidth",
	"UserComment",
	"Videoai",
	"XMP",
	"XMP:Creator",
	"XMP:Description",
	"XMP:Rights",
	"XMP:Software",
	"XMP:Title",
];
const exifTags = fc.dictionary(fc.constantFrom(...TAGS), tagValue, {
	maxKeys: 8,
});

const comfyNode = fc.record(
	{
		class_type: fc.oneof(
			fc.constantFrom(
				"CLIPTextEncode",
				"KSampler",
				"CheckpointLoaderSimple",
				"EmptyLatentImage",
			),
			fc.jsonValue(),
		),
		inputs: fc.dictionary(
			fc.constantFrom("text", "seed", "steps", "cfg", "ckpt_name", "width"),
			fc.jsonValue(),
		),
	},
	{ requiredKeys: [] },
);
const chunkText = fc.oneof(
	fc.string(),
	fc.json(),
	fc.dictionary(fc.string(), comfyNode).map((g) => JSON.stringify(g)),
);
const pngText = fc.dictionary(
	fc.constantFrom("prompt", "workflow", "parameters", "Parameters", "Comment"),
	chunkText,
);

describe("platform parsers, on tags nobody planned for", () => {
	it("always answer, with text where text is expected", () => {
		fc.assert(
			fc.property(exifTags, pngText, (tags, chunks) => {
				const read = detectAndParse(tags, chunks);
				proposeOriginClass({
					table: "ai",
					c2paSummary: null,
					exifTags: tags,
					platform: read.platform,
					platformData: read.data,
				});
				expect(typeof read.platform).toBe("string");
				expect(read.coverage).toBeGreaterThanOrEqual(0);
				expect(read.coverage).toBeLessThanOrEqual(100);
				for (const field of [
					"prompt",
					"modelName",
					"modelVersion",
					"seed",
				] as const)
					expect(typeof read.data[field], field).toBe("string");
				for (const field of ["width", "height"] as const)
					expect(typeof read.data[field], field).toBe("number");
			}),
			fuzz(600),
		);
	});

	it("the video probe always answers, never with a length or size that is not a number", () => {
		fc.assert(
			fc.property(
				fc.dictionary(
					fc.constantFrom(
						"Duration",
						"MediaDuration",
						"VideoFrameRate",
						"ImageWidth",
						"ImageHeight",
						"MajorBrand",
						"CompressorID",
						"CreateDate",
					),
					tagValue,
				),
				(tags) => {
					const v = probeVideoTags(tags);
					for (const n of [v.durationSeconds, v.frameRate])
						expect(n === null || Number.isFinite(n)).toBe(true);
					expect(Number.isFinite(v.width)).toBe(true);
					expect(Number.isFinite(v.height)).toBe(true);
				},
			),
			fuzz(1000),
		);
	});
});

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(name: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(name, "ascii"), data]);
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([len, body, crc]);
}

const anyBytes = fc
	.uint8Array({ maxLength: 200 })
	.map((b) => Buffer.from(b.buffer, b.byteOffset, b.length));

// Latin-1 with no zero byte: what a keyword and a tEXt chunk's text may hold.
const latin1 = (minLength: number, maxLength: number) =>
	fc
		.array(fc.integer({ min: 1, max: 255 }), { minLength, maxLength })
		.map((codes) => String.fromCharCode(...codes));

describe("PNG text, on damaged files", () => {
	it("any bytes give text or nothing", () => {
		const parts = fc.array(
			fc.oneof(
				anyBytes,
				fc
					.tuple(fc.constantFrom("tEXt", "iTXt", "IHDR", "IEND"), anyBytes)
					.map(([name, data]) => chunk(name, data)),
			),
			{ maxLength: 6 },
		);
		fc.assert(
			fc.property(parts, fc.nat(400), (list, cut) => {
				const file = Buffer.concat([SIGNATURE, ...list]);
				for (const bytes of [file, file.subarray(0, cut)])
					for (const text of Object.values(pngTextChunks(bytes)))
						expect(typeof text).toBe("string");
				for (const part of list) parseITxt(part);
			}),
			fuzz(1000),
		);
	});

	it("what was written is read back, whatever the keyword and text", () => {
		fc.assert(
			fc.property(
				fc.oneof(latin1(1, 79), fc.constantFrom("__proto__", "constructor")),
				fc.string({ unit: "grapheme" }),
				latin1(0, 60),
				fc.boolean(),
				(keyword, text, plain, compressed) => {
					const body = Buffer.from(text, "utf8");
					const iTXt = chunk(
						"iTXt",
						Buffer.concat([
							Buffer.from(keyword, "latin1"),
							Buffer.from([0, compressed ? 1 : 0, 0, 0, 0]),
							compressed ? deflateSync(body) : body,
						]),
					);
					const tEXt = chunk(
						"tEXt",
						Buffer.from(`${keyword}\0${plain}`, "latin1"),
					);
					const own = (file: Buffer) =>
						Object.getOwnPropertyDescriptor(pngTextChunks(file), keyword)
							?.value;
					expect(own(Buffer.concat([SIGNATURE, iTXt]))).toBe(text);
					expect(own(Buffer.concat([SIGNATURE, tEXt]))).toBe(plain);
				},
			),
			fuzz(500),
		);
	});
});
