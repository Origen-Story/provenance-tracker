// Item 3: SHA-256 of a large file, a piece at a time.
import { createSHA256 } from "hash-wasm";
import { Sha256 } from "../../../public-viewer/src/sha256.js";

const PIECE = 16 * 1024 * 1024;
const hex = (bytes: Uint8Array) =>
	Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function pieces(file: Blob, take: (bytes: Uint8Array) => void) {
	for (let at = 0; at < file.size; at += PIECE)
		take(new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()));
}

async function timed(file: Blob, run: () => Promise<string>) {
	const t0 = performance.now();
	const sha256 = await run();
	const ms = performance.now() - t0;
	return {
		size: file.size,
		sha256,
		ms: Math.round(ms),
		mbPerSecond: Math.round(file.size / 1e6 / (ms / 1000)),
	};
}

export const hashWithWasm = (file: Blob) =>
	timed(file, async () => {
		const h = await createSHA256();
		await pieces(file, (b) => h.update(b));
		return h.digest("hex");
	});

/** The public viewer's own plain-JavaScript SHA-256 (D58). */
export const hashWithViewer = (file: Blob) =>
	timed(file, async () => {
		const h = new Sha256();
		await pieces(file, (b) => h.update(b));
		return h.hex();
	});

/** Web Crypto has no incremental digest: the whole file must be in memory. */
export const hashWithWebCrypto = (file: Blob) =>
	timed(file, async () =>
		hex(
			new Uint8Array(
				await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
			),
		),
	);
