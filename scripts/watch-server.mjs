// `npm run server:dev`: the API server, started again when its code is
// edited. The arguments are Node's, as for `node`: options, then the program.
// Why this is not `node --watch`: scripts/lib/watch-server.mjs.

import path from "node:path";
import { runWatched } from "./lib/watch-server.mjs";

const repo = path.join(import.meta.dirname, "..");
// What the server's code is: its own folder and the two packages it imports.
const watcher = runWatched({
	roots: ["src/server", "packages/core/src", "packages/core-node/src"].map(
		(folder) => path.join(repo, folder),
	),
	args: process.argv.slice(2),
});

for (const signal of ["SIGINT", "SIGTERM"])
	process.on(signal, () => watcher.stop().then(() => process.exit(0)));
