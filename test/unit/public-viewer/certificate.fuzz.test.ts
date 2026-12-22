// The public page reads whatever file a visitor picks. For anything it cannot
// be sure of it must stop with NotSure and a reason, never another error.

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
	cbor,
	Tagged,
	type CborValue,
} from "@provenancetracker/core/manifest/cose.ts";
import {
	decodeCbor,
	NotSure,
	signingCertificate,
} from "../../../public-viewer/src/certificate.js";
import { fuzz } from "../../../packages/core/test/helpers/fuzz.ts";

const bytes = fc.uint8Array({ maxLength: 120 });

/** A length-prefixed box as MP4, PNG and JUMBF files use, its length sometimes a lie. */
const box = (body: fc.Arbitrary<Uint8Array>) =>
	fc
		.tuple(
			fc.constantFrom("ftyp", "uuid", "jumb", "jumd", "moov", "caBX", "cbor"),
			body,
			fc.oneof(
				{ weight: 4, arbitrary: fc.constant(null) },
				fc.integer({ min: 0, max: 0xffffffff }),
			),
		)
		.map(([type, content, lie]) => {
			const out = Buffer.alloc(8 + content.length);
			out.writeUInt32BE(lie ?? out.length, 0);
			out.write(type, 4, "latin1");
			out.set(content, 8);
			return new Uint8Array(out);
		});
const boxes = fc
	.array(box(fc.oneof(bytes, box(bytes), box(box(bytes)))), { maxLength: 4 })
	.map((list) => new Uint8Array(Buffer.concat(list)));

const starts = [
	[],
	[...Buffer.from("\0\0\0\x0cftypmp42")],
	[...Buffer.from("RIFF\xff\0\0\0WAVE", "latin1")],
	[137, 80, 78, 71, 13, 10, 26, 10],
	[0xff, 0xd8, 0xff, 0xeb],
];

describe("the certificate reader, on files that are not what they seem", () => {
	it("gives a fingerprint or says it is not sure", async () => {
		await fc.assert(
			fc.asyncProperty(
				fc.constantFrom(...starts),
				fc.oneof(bytes, boxes),
				async (start, rest) => {
					try {
						const found = await signingCertificate(
							new Blob([new Uint8Array(start), new Uint8Array(rest)]),
						);
						expect(found.sha256).toMatch(/^[0-9a-f]{64}$/);
					} catch (err) {
						expect(err).toBeInstanceOf(NotSure);
					}
				},
			),
			fuzz(1500),
		);
	});

	it("CBOR: any bytes are read or refused with NotSure", () => {
		fc.assert(
			fc.property(bytes, (b) => {
				try {
					const { end } = decodeCbor(b);
					expect(end).toBeLessThanOrEqual(b.length);
				} catch (err) {
					expect(err).toBeInstanceOf(NotSure);
				}
			}),
			fuzz(3000),
		);
	});

	it("CBOR: the page reads back what the tracker writes", () => {
		const { value } = fc.letrec<{ value: CborValue }>((tie) => ({
			value: fc.oneof(
				{ maxDepth: 4 },
				fc.maxSafeInteger(),
				fc.string({ unit: "grapheme" }),
				fc.boolean(),
				fc.constant(null),
				fc.uint8Array({ maxLength: 300 }),
				fc.array(tie("value"), { maxLength: 4 }),
				fc
					.uniqueArray(
						fc.tuple(
							fc.oneof(fc.integer(), fc.string({ unit: "grapheme" })),
							tie("value"),
						),
						{ maxLength: 4, selector: ([k]) => k },
					)
					.map((entries) => new Map<CborValue, CborValue>(entries)),
				fc
					.tuple(fc.nat(70000), tie("value"))
					.map(([tag, v]) => new Tagged(tag, v)),
			),
		}));
		// The reader gives a tag as a plain object; make the two comparable.
		const plain = (v: unknown): unknown =>
			v instanceof Tagged
				? { tag: v.tag, value: plain(v.value) }
				: Array.isArray(v)
					? v.map(plain)
					: v instanceof Map
						? new Map([...v].map(([k, x]) => [k, plain(x)]))
						: v;
		fc.assert(
			fc.property(value, (v) => {
				const written = cbor(v);
				const back = decodeCbor(written);
				expect(back.end).toBe(written.length);
				expect(back.value).toEqual(plain(v));
			}),
			fuzz(1000),
		);
	});
});
