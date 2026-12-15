// The baseline: the same files through the app's own reader (c2pa-node, with
// the pinned binary and trust lists) and the same timeline through core.
// node run/native.ts [name…]
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import {
	loadLibrary,
	readStore,
} from "@provenancetracker/core-node/extract/c2pa-library.ts";
import { openTimeline } from "@provenancetracker/core/timeline/formats/index.js";
import { media, save } from "./work.ts";

const loaded = await loadLibrary({});
if ("unavailable" in loaded) throw new Error(loaded.unavailable);
const only = process.argv.slice(2);

for (const [name, file] of Object.entries(media.media)) {
	if (only.length && !only.includes(name)) continue;
	const h = createHash("sha256");
	let t = performance.now();
	for await (const piece of createReadStream(file, {
		highWaterMark: 16 * 1024 * 1024,
	}))
		h.update(piece as Buffer);
	const hashMs = Math.round(performance.now() - t);
	t = performance.now();
	let store: unknown = null;
	let error: string | null = null;
	try {
		store = await readStore(loaded, file);
	} catch (err) {
		error = (err as Error).message;
	}
	const readMs = Math.round(performance.now() - t);
	const size = statSync(file).size;
	save(`native-${name}`, {
		version: loaded.version,
		size,
		sha256: h.digest("hex"),
		hashMs,
		readMs,
		error,
		store,
	});
	const s = store as { validation_state?: string } | null;
	console.log(
		name,
		size,
		`read ${readMs} ms`,
		`hash ${hashMs} ms`,
		error ?? s?.validation_state ?? "no credentials",
	);
}
if (!only.length)
	save(
		"native-timeline",
		openTimeline(readFileSync(media.xml, "utf8").replace(/^\uFEFF/, "")).parse({
			sequence: 0,
		}),
	);
