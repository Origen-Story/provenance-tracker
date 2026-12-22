// Read one file with the C2PA library in a process of its own, for the test
// that watches what a reading asks the network for (D109). The library's web
// client takes its proxy from the environment a process starts with, so a
// test cannot point the library at its own proxy from inside.
//
//   node read-in-child.ts <file> tracker        as the tracker reads
//   node read-in-child.ts <file> unrestricted   without the list of hosts: the control

import { readFileSync } from "node:fs";
import {
	TRUST_LIST,
	loadLibrary,
	readStore,
	readerSettings,
} from "../../src/extract/c2pa-library.ts";

const [file, mode] = process.argv.slice(2);
const loaded = await loadLibrary({});
if ("unavailable" in loaded) throw new Error(loaded.unavailable);
const context =
	mode === "unrestricted"
		? new loaded.lib.Context(readerSettings(readFileSync(TRUST_LIST, "utf8")))
		: loaded.context;
const store = (await readStore({ ...loaded, context }, file)) as {
	validation_results?: {
		activeManifest?: { failure?: Array<{ code: string }> };
	};
};
console.log(
	JSON.stringify(
		(store.validation_results?.activeManifest?.failure ?? []).map(
			(f) => f.code,
		),
	),
);
