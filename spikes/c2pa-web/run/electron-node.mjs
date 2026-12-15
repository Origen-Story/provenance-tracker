/* global process, performance */
// Item 7: the app's own reader (c2pa-node, the pinned binary) in Electron's
// main process. Writes what it found to the file named by SPIKE_OUT.
import { writeFileSync } from "node:fs";
import { app } from "electron";

const { SPIKE_OUT, SPIKE_FILES } = process.env;
app
	.whenReady()
	.then(async () => {
		const { loadLibrary, readStore } =
			await import("@provenancetracker/core-node/extract/c2pa-library.ts");
		const loaded = await loadLibrary({});
		if ("unavailable" in loaded) throw new Error(loaded.unavailable);
		const out = [];
		for (const file of SPIKE_FILES.split("|")) {
			const t = performance.now();
			const store = await readStore(loaded, file);
			out.push({
				state: store.validation_state,
				ms: Math.round(performance.now() - t),
				mainMB: Math.round(process.memoryUsage().rss / 1e6),
			});
		}
		return { node: process.versions.node, c2pa: loaded.version, out };
	})
	.catch((err) => ({ error: String(err?.stack ?? err).slice(0, 800) }))
	.then((result) => {
		writeFileSync(SPIKE_OUT, JSON.stringify(result));
		app.exit(0);
	});
