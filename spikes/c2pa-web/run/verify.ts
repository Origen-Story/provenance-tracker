// Item 6: judge what the page signed, with the two readers that did not sign
// it: c2patool, and the app's c2pa-node. node run/verify.ts <browser>
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	loadLibrary,
	readStore,
} from "@provenancetracker/core-node/extract/c2pa-library.ts";
import { media, WORK } from "./work.ts";

const C2PATOOL = path.resolve(
	import.meta.dirname,
	"../../../tools/c2patool/c2patool.exe",
);
const loaded = await loadLibrary({});
if ("unavailable" in loaded) throw new Error(loaded.unavailable);

interface Store {
	active_manifest: string;
	validation_state: string;
	manifests: Record<string, { ingredients?: { active_manifest?: string }[] }>;
	validation_results: {
		activeManifest: Record<string, { code: string }[]>;
	};
}
const brief = (s: Store) => {
	const r = s.validation_results.activeManifest;
	const codes = (k: string) =>
		[...new Set((r[k] ?? []).map((x) => x.code))].join(", ") || "none";
	const parents = s.manifests[s.active_manifest].ingredients ?? [];
	return `${s.validation_state}; match: ${
		(r.success ?? [])
			.map((x) => x.code)
			.filter((c) => /Hash\.match/.test(c) && !/hashedURI/.test(c))
			.join(", ") || "NO HASH MATCH"
	}; failures: ${codes("failure")}; manifests ${Object.keys(s.manifests).length}, parent with credentials: ${parents.some((i) => i.active_manifest)}`;
};

const which = process.argv[2];
for (const [name, original] of Object.entries(media.media))
	for (const way of ["signEmbedded", "sidecarStreamed", "sidecarPlain"]) {
		const out = path.join(WORK, `out-${which}-${way}-${name}.bin`);
		if (!existsSync(out)) continue;
		const bytes = readFileSync(out);
		const embedded = way === "signEmbedded";
		const file = path.join(
			WORK,
			`verify${embedded ? path.extname(original) : ".c2pa"}`,
		);
		writeFileSync(file, bytes);
		console.log(`\n${which} ${way} ${name} (${bytes.length} bytes)`);
		for (const [reader, read] of [
			[
				"c2patool ",
				async () =>
					JSON.parse(
						execFileSync(
							C2PATOOL,
							embedded ? [file] : [original, "--external-manifest", file],
							{ encoding: "utf8", maxBuffer: 2 ** 28, stdio: "pipe" },
						),
					),
			],
			[
				"c2pa-node",
				() =>
					embedded
						? readStore(loaded, file)
						: readStore(loaded, original, file),
			],
		] as const)
			try {
				console.log(`  ${reader} ${brief((await read()) as Store)}`);
			} catch (err) {
				console.log(
					`  ${reader} ERROR ${(err as Error).message.slice(0, 300)}`,
				);
			}
	}
