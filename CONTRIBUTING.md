# Contributing

Thank you for looking. Provenance Tracker is shared to show what it does and where it is headed. It has one maintainer, who reviews every pull request alone and answers when he can, so small, focused changes are the ones most likely to land. Who decides what, and how, is in [GOVERNANCE.md](GOVERNANCE.md). Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).

To report a security problem, do not open an issue or a pull request: follow [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 24 (the version in `.nvmrc`, which CI also runs) and Git. Windows, macOS and Linux are all tested.

```bash
git clone https://github.com/Origen-Story/provenance-tracker.git
cd provenance-tracker
npm ci                 # exact versions from package-lock.json; no install scripts run
npm run tools:fetch    # c2patool, the C2PA library's native binary and the trust lists, pinned and checksummed
npm test               # the whole suite, inside the repo guard
```

Before opening a pull request, run the four checks CI runs (CI also builds the app and audits the dependencies):

```bash
npm test
npm run lint
npm run typecheck
npm run format:check
```

`npm test` runs vitest inside a guard (`scripts/test.mjs`) that fails if a test changes the checkout or the suite runs over its time budget. Tests use no network and never sign with real certificates: they work in temporary folders or in-memory catalogs, and make throwaway certificates when they need one. `npm run format` writes Prettier's formatting (tabs; see `prettier.config.js`), so formatting is never a review topic.

`npm run dev` starts the app (the API on port 3001, the pages on [http://localhost:5173](http://localhost:5173)). The [README](README.md) explains what it does and how to use it, and [docs/architecture.md](docs/architecture.md) how it is built.

## The easiest contribution: a platform parser

When the tracker reads a file, it asks each platform parser in turn whether the file is one of its own: a ComfyUI image, an ElevenLabs voice, a Topaz upscale. The first that says yes reads the generation details (prompt, model, seed, size) out of the file's metadata. A parser for a new platform, or a fix to an existing one, is **one module, one fixture and one test**, and touches nothing else.

The platforms wanted and the sample files still to gather are issues, labelled [`platform-parser`](https://github.com/Origen-Story/provenance-tracker/labels/platform-parser) and [`sample-files`](https://github.com/Origen-Story/provenance-tracker/labels/sample-files); the ones marked [`good first issue`](https://github.com/Origen-Story/provenance-tracker/labels/good%20first%20issue) are a good first contribution.

### A worked example: Topaz Gigapixel

[`packages/core/src/extraction/parsers/topaz-gigapixel.js`](packages/core/src/extraction/parsers/topaz-gigapixel.js) is a complete parser in about 50 lines. A parser module exports four things:

```js
export const id = "topaz-gigapixel"; // unique; stored with each reading

// The fields this platform normally fills. Coverage is how many of them a
// file filled: a low score on a known platform means its format has drifted.
export const coreFields = ["modelName", "modelVersion", "width", "height"];

// exifTags is what ExifTool read; chunks holds a PNG's text chunks.
// Return true only for this platform's own files, and false for {} and null.
export function detect(exifTags) {
	return /topaz gigapixel/i.test(toolString(exifTags));
}

// Return the same shape every parser returns: platform, prompt,
// negativePrompt, modelName, modelVersion, seed, width, height, otherParams.
export function parse(exifTags) {
	// ...reads the app version from Software / CreatorTool, and the model
	// and scale from the file name Gigapixel writes
}
```

It is registered in [`parsers/index.js`](packages/core/src/extraction/parsers/index.js), whose order is priority: the first parser whose `detect()` returns true wins. A parser with a precise signal (a tag only that platform writes, a PNG chunk of its own) goes early; one that matches loosely (a word in the Software tag, a pattern in a description) goes late. Gigapixel sits near the top, because it copies its input's source type into its output and would otherwise be taken for whatever made the input. The comment above the list says why each parser sits where it does; add a line for yours.

Its test, [`packages/core/test/extraction/parsers/topaz-gigapixel.test.js`](packages/core/test/extraction/parsers/topaz-gigapixel.test.js), holds the fixture: the tags as ExifTool returned them for a real Gigapixel file, with the file name shortened. It checks three things, and a new parser's test should check the same:

1. `detect()` is true for the fixture and false for another program's tags and for `null`.
2. `parse()` reads the fields the platform carries.
3. `detectAndParse()` reaches the parser through the registry, ahead of the looser parsers, with full coverage.

`registry.test.js` also checks every registered parser: an `id`, `detect` and `parse`, ids unique, and `detect()` false for empty input.

### Writing yours

1. Get a real file from the platform, straight from the tool, and see what it carries: `exiftool -json <file>` if you have ExifTool installed (the tracker reads the same tag names), or the app itself (put the file in a project's media folder, press Scan folders, and open the asset's page, which shows what each file said).
2. Write `packages/core/src/extraction/parsers/<platform>.ts`. New code is TypeScript, using only syntax Node can run directly (no `enum`, no `namespace`; D16). Import it in `index.js` with its `.ts` extension and place it in the list.
3. Write `packages/core/test/extraction/parsers/<platform>.test.ts` with the tags as a fixture, as Gigapixel's test does. A small sample file may go in `packages/core/test/fixtures/` beside the tests that use it; large media stays in `test-fixtures/`, which git ignores.
4. Add a row to the README's table of what is extracted, if the platform is new.

A sample file, or tags copied from one, is committed only if it is your own generation, the platform's terms allow sharing it, and its metadata holds no device serial number, location or other person's details. Trim the tags to what the parser reads if in doubt.

## Rules that every change follows

These come from [CLAUDE.md](CLAUDE.md), the short rule list at the root, and the decisions behind them.

- **This repository is public.** No client, tour or production names in code, fixtures, example data or documents, and no media you do not have the rights to (D1). Example data is made up.
- **No secrets.** `.env` and `certs/` are ignored by git; keep keys, certificates and credentials out of commits, issues and logs.
- **New behaviour comes with a test.** So does a fix: a test that fails without it. What reads files other people made (timelines, tags, credentials) is also fuzzed, on thousands of made-up and damaged inputs (`packages/core/test/helpers/fuzz.ts`).
- **Originals are never changed.** Signing, re-encoding and exporting write a new file.
- **Where code goes.** Pure logic in `packages/core/src/<area>/`, with its tests in `packages/core/test/`; core runs SQL on a catalog it is handed and never opens a file (lint enforces this). What touches the machine (files, folders, settings, the command line) is `packages/core-node/`. The app's routes and thin wrappers are in `src/server/`. The public viewer stays JavaScript.
- **The local API stays local.** No login exists, so nothing may widen who can reach it. Read [docs/threat-model.md](docs/threat-model.md) before changing anything under `src/server/`.

### The catalog format

A project's catalog is a versioned file format ([spec/README.md](spec/README.md), D26). `CATALOG_FORMAT_STATUS` in `packages/core/src/catalog/format.ts` says whether the newest format is still a draft or released.

- **While it is a draft**, its SQL may change: edit it and run `npm run catalog:write`, which writes the published SQL and the sample catalog.
- **Once it is released** (formats 1 to 3 all are), it never changes. A change is a new format: a new schema file, an upgrade step from the one before, its own sample catalog, and a decision entry.

A field a person can edit (`catalog/fields.ts`) changes only through `catalog/edit.ts`, which records its history in the same transaction.

### Dependencies

A tool that signs files is worth attacking through its dependencies, so the rules are strict ([docs/dependencies.md](docs/dependencies.md), D20, D86):

- versions are exact, and the lockfile is committed;
- a release is taken only once it is at least 7 days old (a security fix that reaches the tracker: 1 day);
- a new runtime dependency needs a stated reason in the decisions log, and a new development tool a reason in the pull request;
- helper programs come from `npm run tools:fetch`, pinned and checksummed.

Renovate proposes updates; please do not open pull requests that only bump versions.

## Commits

### Sign-off (Developer Certificate of Origin)

Every commit carries a `Signed-off-by:` line. It states that you wrote the change, or otherwise have the right to submit it, under the project's license: the [Developer Certificate of Origin](https://developercertificate.org). Git adds it for you:

```bash
git commit -s
```

The name and email come from your git settings and are public once pushed. A check on every pull request fails if any commit lacks the line. To add it to the commits already on your branch, run `git rebase --signoff origin/main` and push your branch again (`git push --force-with-lease`; this rewrites your own branch only).

There is no contributor license agreement. Contributions are accepted under the Apache License 2.0, as section 5 of [LICENSE](LICENSE) says.

### Message style

Look at `git log` for examples. A commit message has:

- a subject line in plain English that says what changed, under about 70 characters, with no full stop: `Media page: Scan folders, first folder on top, quieter steps`. Name the part of the app or the decision it carries when that helps (`D92: confirming the tracker's composite keeps the origin of its cut`);
- a blank line, then a body in plain sentences, wrapped at about 72 characters: why the change was needed, what it does, and anything a reviewer should know (what it deliberately leaves alone, what follows from it);
- the trailers last: `Co-Authored-By:` for any co-author, then `Signed-off-by:`.

One change per commit where you can. Do not rewrite `main`'s history.

## Pull requests

Changes reach `main` only through a pull request with CI green; `main` is protected, and only the maintainer merges. The pull request template asks for:

- **what changes and why**, in plain English;
- **how you checked it**: the four commands above, and anything you tried by hand in the app;
- **the decision entry**, if the change needs one;
- **whether AI helped**, and where.

A change based on another open pull request's branch stays a draft until that one is merged.

### AI-assisted contributions

They are welcome. Say so in the pull request (the template has a box), and say which parts. The person who signs off answers for every line, as for any change: you have read it, you understand it, you can explain it in review, and you have the right to submit it. A `Co-Authored-By:` trailer naming the assistant is a good way to record it in the commit too.

This repository itself is mostly written with Claude, Anthropic's coding assistant, working with the maintainer, who reviews and signs off every change; the `Co-Authored-By:` trailers on its commits say so.

## The decisions log

[docs/decisions.md](docs/decisions.md) is a short numbered log of the decisions that shape the code: `D1`, `D2`, and so on, each dated, each saying what was decided and why. Read the entries for the area you are changing before you change it; code and documents refer to them by number.

A change needs a new entry when it:

- changes a format others rely on (the catalog, a schema in `spec/`, what is signed into a file, the public export);
- adds a runtime dependency, or breaks one of the rules above as a recorded exception;
- changes what the tracker decides about a file (its origin, its source type, how it is signed or verified), or what leaves the machine;
- reverses or narrows an earlier decision.

A bug fix, a new parser, a page change or a test does not, unless it does one of those. Old entries are never rewritten: a new entry says which one it supersedes or amends. Take the next free number; if another pull request takes it first, the later one renumbers before it is merged. If you are unsure whether your change needs an entry, ask in the pull request.

## Issues

Use the templates: one for a bug, one to ask for a platform parser. Before asking for a feature, search the [open issues](https://github.com/Origen-Story/provenance-tracker/issues) and [docs/planned-features.md](docs/planned-features.md), which holds what waits on a decision, a new format or real use.

To find something to work on, start with the [`good first issue`](https://github.com/Origen-Story/provenance-tracker/labels/good%20first%20issue) and [`help wanted`](https://github.com/Origen-Story/provenance-tracker/labels/help%20wanted) labels.
