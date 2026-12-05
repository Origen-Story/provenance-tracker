// Prints the last `npm run test:coverage` report as a Markdown table, for a CI
// job summary (`>> "$GITHUB_STEP_SUMMARY"`). Coverage is reported, never a
// reason to fail: with no report it says so and exits 0.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
	COVERAGE_DIRECTORY,
	SUMMARY_FILE,
	summaryMarkdown,
} from "./lib/coverage.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const file = path.join(COVERAGE_DIRECTORY, SUMMARY_FILE);

console.log("### Test coverage\n");
if (!existsSync(file)) {
	console.log(`No coverage report at ${file}.`);
} else {
	console.log(summaryMarkdown(JSON.parse(readFileSync(file, "utf8")), ROOT));
	console.log(
		"\nReported only: no threshold fails a run. Made by `npm run test:coverage`.",
	);
}
