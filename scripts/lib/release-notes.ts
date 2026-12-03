// What the release workflow (.github/workflows/release.yml) checks before it
// makes a release, and the notes it publishes (docs/releasing.md, D95).
// Pure: the command (scripts/release-notes.ts) reads the files.

/** A release tag: v and three numbers. Nothing else is released. */
const TAG = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** The version a release tag names, or an error saying why it is not one. */
export function versionOfTag(tag: string): string {
	if (!TAG.test(tag))
		throw new Error(
			`"${tag}" is not a release tag: a release is tagged v<major>.<minor>.<patch>, such as v0.3.0.`,
		);
	return tag.slice(1);
}

/**
 * Every package.json in the repository carries the version being released
 * (the root and each workspace); `versions` maps a file to its version.
 */
export function checkVersions(
	version: string,
	versions: Record<string, string>,
): void {
	const wrong = Object.entries(versions).filter(([, v]) => v !== version);
	if (wrong.length)
		throw new Error(
			`The release is ${version}, but ${wrong.map(([file, v]) => `${file} says ${v}`).join(", ")}.`,
		);
}

/**
 * The CHANGELOG.md section for `version` (Keep a Changelog: a heading
 * `## [0.3.0] - 2026-12-10`), without its heading, up to the next section or
 * the link list at the foot. A release needs the section dated; a rehearsal
 * also takes `Unreleased` in place of the date.
 */
export function changelogSection(
	changelog: string,
	version: string,
	{ dated }: { dated: boolean },
): string {
	const lines = changelog.replaceAll("\r\n", "\n").split("\n");
	const heading = `## [${version}] - `;
	const start = lines.findIndex((l) => l.startsWith(heading));
	if (start === -1)
		throw new Error(
			`CHANGELOG.md has no section for ${version} (a heading "${heading}<date>").`,
		);
	const date = lines[start].slice(heading.length).trim();
	if (!DATE.test(date) && !(date === "Unreleased" && !dated))
		throw new Error(
			dated
				? `CHANGELOG.md's section for ${version} is dated "${date}". Date it (YYYY-MM-DD) before tagging.`
				: `CHANGELOG.md's section for ${version} is dated "${date}": a date (YYYY-MM-DD) or Unreleased.`,
		);
	let end = start + 1;
	while (
		end < lines.length &&
		!lines[end].startsWith("## ") &&
		!/^\[[^\]]+\]: /.test(lines[end])
	)
		end++;
	const body = lines
		.slice(start + 1, end)
		.join("\n")
		.trim();
	if (!body) throw new Error(`CHANGELOG.md's section for ${version} is empty.`);
	return body;
}

/** The notes a release is published with: its changelog section and how to check its files. */
export function releaseNotes(
	section: string,
	{ tag, repository }: { tag: string; repository: string },
): string {
	return `${section}

## Checking this release

The tag is signed with the maintainer's SSH key, and every file below is attested by the workflow that built it from that tag. To check a file you downloaded, with the [GitHub CLI](https://cli.github.com):

\`\`\`
gh attestation verify <file> --repo ${repository}
\`\`\`

To check the tag in a clone:

\`\`\`
git -c gpg.ssh.allowedSignersFile=.github/allowed_signers verify-tag ${tag}
\`\`\`

\`SHA256SUMS\` lists each file's SHA-256. How releases are made: [docs/releasing.md](https://github.com/${repository}/blob/${tag}/docs/releasing.md).
`;
}
