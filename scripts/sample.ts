// `npm run sample`: the app, open on a small finished project, to try
// scanning, classifying, signing and exporting without files of your own.
//
// It runs apart from your own tracker: its project and settings are in a new
// temporary folder, and the app is one server on a free port. The two-server
// setup of `npm run dev` would not do, since its pages always talk to port
// 3001, where your own tracker, with your own projects, may be running.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { endExifTool } from "@provenancetracker/core-node/extract/exiftool.ts";
import { PINNED_BINARY } from "@provenancetracker/core-node/extract/c2pa-library.ts";
import { build } from "vite";
import { makeSample } from "./lib/sample.ts";

const REPO = path.join(import.meta.dirname, "..");

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const probe = createServer();
		probe.once("error", reject);
		probe.listen(0, "127.0.0.1", () => {
			const { port } = probe.address() as { port: number };
			probe.close(() => resolve(port));
		});
	});
}

if (!existsSync(PINNED_BINARY)) {
	console.error(
		"The sample needs the C2PA library's own file. Fetch it once, then try again:\n\n  npm run tools:fetch\n",
	);
	process.exit(1);
}

console.log("Making the sample project…");
const folder = mkdtempSync(path.join(tmpdir(), "provenancetracker-sample-"));
const sample = await makeSample(folder);
await endExifTool();
console.log("Building the app…");
await build({
	root: path.join(REPO, "src", "client"),
	configFile: path.join(REPO, "vite.config.js"),
	logLevel: "error",
});

const port = await freePort();
const server = spawn(
	process.execPath,
	[
		"--disable-warning=ExperimentalWarning",
		path.join(REPO, "src", "server", "index.js"),
	],
	{
		stdio: "inherit",
		env: {
			...process.env,
			NODE_ENV: "production",
			HOST: "127.0.0.1",
			PORT: String(port),
			PROVENANCETRACKER_SETTINGS: sample.settingsPath,
		},
	},
);
server.on("exit", (code) => process.exit(code ?? 0));
// Ctrl+C reaches the server too; it ends, and this ends with it.
process.on("SIGINT", () => {});
process.on("SIGTERM", () => server.kill());

// Said once the app answers, so the address works when it is read.
const address = `http://localhost:${port}`;
for (let tries = 0; tries < 100; tries++) {
	const up = await fetch(`${address}/api/health`).then(
		(r) => r.ok,
		() => false,
	);
	if (up) break;
	await new Promise((resolve) => setTimeout(resolve, 100));
}

console.log(`
The sample project is ready. Open:

  ${address}

Its files are in ${folder}
Nothing there touches your own projects or settings; delete it when you are done.${
	sample.canSign
		? ""
		: "\n\nopenssl was not found, so no throwaway certificate was made and signing can't be tried."
}
Press Ctrl+C to stop.
`);
