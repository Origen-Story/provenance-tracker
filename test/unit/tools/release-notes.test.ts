import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
	changelogSection,
	checkVersions,
	releaseNotes,
	versionOfTag,
} from "../../../scripts/lib/release-notes.ts";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const versionIn = (file: string): string => JSON.parse(read(file)).version;

const CHANGELOG = `# Changelog

Intro.

## [0.4.0] - Unreleased

### Added

- Something new.

## [0.3.0] - 2026-12-10

### Added

- The first release.

[0.4.0]: https://example.com/0.4.0
[0.3.0]: https://example.com/0.3.0
`;

describe("a release tag", () => {
	it("is v and three numbers", () => {
		expect(versionOfTag("v0.3.0")).toBe("0.3.0");
		expect(versionOfTag("v10.0.12")).toBe("10.0.12");
	});

	it("is nothing else: no shell text, no pre-release, no leading zeros", () => {
		for (const tag of [
			"0.3.0",
			"v0.3",
			"v0.3.0-rc.1",
			"v01.3.0",
			"v0.3.0;id",
			"v0.3.0$(id)",
			"v0.3.0\n",
			"",
		])
			expect(() => versionOfTag(tag), tag).toThrow(/not a release tag/);
	});
});

describe("the versions a release checks", () => {
	it("pass when every package.json carries the release's version", () => {
		expect(() =>
			checkVersions("0.3.0", { "package.json": "0.3.0", "a.json": "0.3.0" }),
		).not.toThrow();
	});

	it("name each file that does not", () => {
		expect(() =>
			checkVersions("0.3.0", { "package.json": "0.3.0", "a.json": "0.2.0" }),
		).toThrow("a.json says 0.2.0");
	});

	it("agree in this checkout, and CHANGELOG.md has a section for them", () => {
		const version = versionIn("package.json");
		checkVersions(version, {
			"packages/core/package.json": versionIn("packages/core/package.json"),
			"packages/core-node/package.json": versionIn(
				"packages/core-node/package.json",
			),
		});
		expect(
			changelogSection(read("CHANGELOG.md"), version, { dated: false }),
		).not.toBe("");
	});
});

describe("a version's changelog section", () => {
	it("is its body, up to the next section", () => {
		expect(changelogSection(CHANGELOG, "0.4.0", { dated: false })).toBe(
			"### Added\n\n- Something new.",
		);
	});

	it("stops at the link list at the foot", () => {
		expect(changelogSection(CHANGELOG, "0.3.0", { dated: true })).toBe(
			"### Added\n\n- The first release.",
		);
	});

	it("reads a file with Windows line endings the same", () => {
		expect(
			changelogSection(CHANGELOG.replaceAll("\n", "\r\n"), "0.3.0", {
				dated: true,
			}),
		).toBe("### Added\n\n- The first release.");
	});

	it("must be dated for a release; a rehearsal also takes Unreleased", () => {
		expect(() =>
			changelogSection(CHANGELOG, "0.4.0", { dated: true }),
		).toThrow(/Date it \(YYYY-MM-DD\) before tagging/);
		expect(() =>
			changelogSection(
				CHANGELOG.replace("2026-12-10", "soon"),
				"0.3.0",
				{ dated: false },
			),
		).toThrow(/a date \(YYYY-MM-DD\) or Unreleased/);
	});

	it("must exist and say something", () => {
		expect(() =>
			changelogSection(CHANGELOG, "0.5.0", { dated: false }),
		).toThrow(/no section for 0.5.0/);
		expect(() =>
			changelogSection("## [0.5.0] - 2026-12-11\n\n## [0.4.0] - x\n", "0.5.0", {
				dated: true,
			}),
		).toThrow(/is empty/);
	});

	it("is found by its exact version, not a longer one", () => {
		const text = "## [0.3.10] - 2027-01-01\n\n- Later.\n";
		expect(() => changelogSection(text, "0.3.1", { dated: true })).toThrow(
			/no section for 0.3.1/,
		);
	});
});

describe("the release notes", () => {
	it("are the section, then how to check the tag and the files", () => {
		const notes = releaseNotes("### Added\n\n- The first release.", {
			tag: "v0.3.0",
			repository: "owner/repo",
		});
		expect(notes.startsWith("### Added\n\n- The first release.\n")).toBe(true);
		expect(notes).toContain("gh attestation verify <file> --repo owner/repo");
		expect(notes).toContain(
			"git -c gpg.ssh.allowedSignersFile=.github/allowed_signers verify-tag v0.3.0",
		);
		expect(notes).toContain(
			"https://github.com/owner/repo/blob/v0.3.0/docs/releasing.md",
		);
	});
});
