// Checks a release and writes its notes; the release workflow runs it.
//
//   node scripts/release-notes.ts --tag v0.3.0 --out notes.md   a release
//   node scripts/release-notes.ts --out notes.md                 a rehearsal
//
// A release: the tag is v<major>.<minor>.<patch>, every package.json carries
// that version, and CHANGELOG.md has a dated section for it. A rehearsal takes
// the version from package.json and also accepts a section still marked
// Unreleased. Prints the version; the notes go to --out. Any failed check
// stops it with a sentence saying what to fix.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
	changelogSection,
	checkVersions,
	releaseNotes,
	versionOfTag,
} from "./lib/release-notes.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const versionIn = (file: string): string => JSON.parse(read(file)).version;

try {
	const { values } = parseArgs({
		options: { tag: { type: "string" }, out: { type: "string" } },
	});
	if (!values.out) throw new Error("Say where the notes go: --out <file>.");
	const rehearsal = values.tag === undefined;
	// A rehearsal checks package.json's version as it would a tag's, since the
	// workflow hands the version on to later steps.
	const version = versionOfTag(
		rehearsal ? `v${versionIn("package.json")}` : values.tag!,
	);
	const tag = `v${version}`;
	checkVersions(version, {
		"package.json": versionIn("package.json"),
		"packages/core/package.json": versionIn("packages/core/package.json"),
		"packages/core-node/package.json": versionIn(
			"packages/core-node/package.json",
		),
	});
	const section = changelogSection(read("CHANGELOG.md"), version, {
		dated: !rehearsal,
	});
	const repository =
		process.env.GITHUB_REPOSITORY ?? "Origen-Story/provenance-tracker";
	writeFileSync(values.out, releaseNotes(section, { tag, repository }));
	console.log(version);
} catch (err) {
	console.error(`release-notes: ${(err as Error).message}`);
	process.exit(1);
}
