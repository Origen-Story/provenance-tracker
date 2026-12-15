// Item 6: the hash that ties a manifest to an MP4 or MOV (c2pa.hash.bmff.v3),
// worked out a piece at a time, so the file is never held in memory.
//
// As c2pa-rs computes it (bmff_to_jumbf_exclusions, hash_stream_by_alg): the
// file's top-level boxes in order, each preceded by its offset as 8 bytes,
// big-endian, leaving out the C2PA box, ftyp, mfra, free and skip whole.
import { createSHA256 } from "hash-wasm";

const PIECE = 16 * 1024 * 1024;
const C2PA_UUID = [
	0xd8, 0xfe, 0xc3, 0xd6, 0x1b, 0x0e, 0x48, 0x3c, 0x92, 0x97, 0x58, 0x28, 0x87,
	0x7e, 0xc4, 0x81,
];
const LEFT_OUT = ["ftyp", "mfra", "free", "skip"];

interface Box {
	type: string;
	start: number;
	size: number;
	c2pa: boolean;
}

export async function topLevelBoxes(file: Blob): Promise<Box[]> {
	const boxes: Box[] = [];
	for (let at = 0; at + 8 <= file.size;) {
		const v = new DataView(await file.slice(at, at + 32).arrayBuffer());
		const type = String.fromCharCode(...[4, 5, 6, 7].map((i) => v.getUint8(i)));
		let size = v.getUint32(0);
		if (size === 1) size = Number(v.getBigUint64(8));
		else if (size === 0) size = file.size - at;
		if (size < 8 || at + size > file.size)
			throw new Error(`Not a whole MP4: box "${type}" at ${at}`);
		const c2pa =
			type === "uuid" &&
			size >= 24 &&
			C2PA_UUID.every((b, i) => v.getUint8(8 + i) === b);
		boxes.push({ type, start: at, size, c2pa });
		at += size;
	}
	return boxes;
}

export async function bmffHash(file: Blob) {
	const boxes = await topLevelBoxes(file);
	const h = await createSHA256();
	for (const box of boxes) {
		if (box.c2pa || LEFT_OUT.includes(box.type)) continue;
		const offset = new DataView(new ArrayBuffer(8));
		offset.setBigUint64(0, BigInt(box.start));
		h.update(new Uint8Array(offset.buffer));
		const end = box.start + box.size;
		for (let at = box.start; at < end; at += PIECE)
			h.update(
				new Uint8Array(
					await file.slice(at, Math.min(end, at + PIECE)).arrayBuffer(),
				),
			);
	}
	const exclusion = (xpath: string, data: unknown = null) => ({
		xpath,
		length: null,
		data,
		subset: null,
		version: null,
		flags: null,
		exact: null,
	});
	return {
		boxes: boxes.map((b) => (b.c2pa ? "C2PA" : b.type)),
		hasCredentials: boxes.some((b) => b.c2pa),
		assertion: {
			exclusions: [
				exclusion("/uuid", [{ offset: 8, value: C2PA_UUID }]),
				...LEFT_OUT.map((t) => exclusion(`/${t}`)),
			],
			alg: "sha256",
			hash: [...h.digest("binary")],
			name: "jumbf manifest",
		},
	};
}
