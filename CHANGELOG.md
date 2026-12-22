# Changelog

Notable changes to Provenance Tracker, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). While the version is 0.x, a minor release may change a command or a file format; when it does, its section says so and how to move.

This file starts at 0.3.0, the first public release. The history before it is in the numbered decisions of [docs/decisions.md](docs/decisions.md) and in the git log. How a release is made and checked: [docs/releasing.md](docs/releasing.md).

## [Unreleased]

### Added

- **provenancetracker.org.** A one-page site for the project, in `site/`, with the demo film's public record in the public viewer, built from this repository with `npm run site:build` (D107).
- **The Statement tab lists earlier versions** of the creator's statement, with who saved each and when ([#191](https://github.com/Origen-Story/provenance-tracker/pull/191)).
- **The public viewer compares the signing certificate for JPEG files** too ([#193](https://github.com/Origen-Story/provenance-tracker/pull/193)).

### Changed

- **A signature is described as what it shows, and no more** (D106). The public page's header names the certificate that signed ("Signed on … by the certificate …") and, on a line of its own, the maker as the creator's statement gives them ("The creator's statement says it was made by …"), verified only when a trusted identity names them. A certificate on no trust list reads "Unchanged since signing, signer not verified", where it read "Valid, unrecognised issuer", with a look of its own in the app; one on the C2PA trust list reads "Unchanged since signing, signer on the C2PA trust list". One sentence wherever a signature is described says it shows the file is unchanged and which certificate signed it, not that what the file says is true. Each source on the public page says under its class whether the creator set it or the tracker proposed it. An identity nobody vouched for reads "self-declared, not verified" everywhere. Records already published read in the new words with no new export; the record format does not change.

- **provenancetracker.org, redesigned** (D108): five sections, a dark frame around a light page, the demo at full width, and a link preview.
- **The C2PA library is 0.12.3** (c2pa-rs 0.92.4), from 0.12.1. Run `npm ci` and `npm run tools:fetch -- --force` after updating: the tracker loads only the matching library file.
- **`unzipper` is 0.12.5**, which fixes [GHSA-2756-j7rr-9464](https://github.com/advisories/GHSA-2756-j7rr-9464) (a crafted zip could write into a neighbouring folder). It never reached the tracker: only the C2PA library's install script uses it, and install scripts don't run. The library still asks for the old version, so `package.json` overrides it, and the audit has no exceptions left.
- **The public viewer on a page of its own layout** (D108). New options `fit: false` and `signatureFold`; a film whose content matched reads "Unchanged since signing" where it read "Recorded as sound"; the statement's author stands after it without a dash.

### Fixed

- **One file with unusual tags no longer stops a project's classification.** A photo that names two creators, or software called "2024", reaches the tracker as a list or a number, and a platform parser failed on it, for every file. Found by the new fuzz tests, with three smaller faults: a timeline that states a frame rate of 0, a ComfyUI prompt linked from another node, and a video that states an endless frame rate.
- **Reading a file no longer contacts a server the file names** (D109). A file with an Adobe-verified identity made the C2PA library ask Adobe's server for a key each time it was read. The library may now connect to nothing when it reads, and only to the time-stamp service when it signs with a time stamp. Such an identity reads "not checked".
- **Signing with your identity no longer fails** when a source carries an identity whose issuer can't be reached (D109).
- **Signing a finished edit no longer refuses a source whose credentials were last read by an older reader** and only come back in another order. It said they were not what the review showed, though nothing had changed.
- **The public viewer far down a page** (D108) no longer shrinks its video to 320 pixels, and with `themeToggle: false` no longer writes "null" on the page.
- **The assets list finds a finished edit by the origin its badge shows**, where it was listed under Unknown ([#192](https://github.com/Origen-Story/provenance-tracker/pull/192)).
- **A link inside a media folder can't lead an added file or a preview out of it** (D105, [#185](https://github.com/Origen-Story/provenance-tracker/pull/185)).
- **A project can be made in the home folder of a Mac or Linux computer that has Dropbox.** Dropbox's settings folder, `~/.dropbox`, was taken for the mark of a synced folder, so everything in the home folder was refused as inside Dropbox. A folder that is synced is still refused.

## [0.3.0] - 2026-12-07

The first public release: a local web app, run from a clone, that records where the material in a film came from and signs the finished edit with C2PA Content Credentials that say so, clip by clip.

### Added

- **Projects are folders.** A project's catalog is one SQLite file inside its folder (catalog format 3, specified in `spec/catalog/`), so the folder can be copied, archived or moved whole. Media folders stay where they are, inside the project or on other drives; this machine's settings, including where its signing key is, never go in the project.
- **Every file recorded by its SHA-256**: new files, moves, re-renders (a new version of the same asset) and duplicates. Originals are never changed; signing writes a new file beside them.
- **What each file says, read**: ExifTool metadata, embedded C2PA manifests and their trust, PNG text, `.xmp` and `.c2pa` sidecars, and the generation details that ComfyUI, MidJourney, Magnific (formerly Freepik), Adobe Firefly, ElevenLabs and Topaz tools write.
- **Each asset placed on the origin spectrum**: Captured, Digital without generative AI, Enhanced, Hybrid, Generative AI, or Unknown, from its IPTC digital source type. The tracker proposes; a person confirms, and every change is kept in the catalog's history under their name.
- **Finished edits and their timelines.** The edit's Final Cut Pro XML (from Premiere or Resolve) is matched clip by clip to the assets, and the film's composition is worked out moment by moment, with the edit's own origin from its cut.
- **Signing a new copy of the finished edit** (C2PA 2.5, with the CAWG metadata and training-and-mining assertions): every asset it uses as an ingredient, with its class and when it plays, a chosen thumbnail, the creator's statement and, optionally, the creator's CAWG identity and a trusted time stamp. Source files can be signed into `.c2pa` sidecars. The C2PA library signs; c2patool is a fallback.
- **A public record and a viewer.** A signed copy's public record (`<name>.provenance.json`, format 3 in `spec/`) and the public viewer, a page section with no build step that shows the film's composition as it plays and lets a visitor check a copy's SHA-256 on their own device.
- **A command line** (`npm run cli -- help`) for the same work as the pages: projects, media folders, scanning, reading, classifying, signing, publishing and checking a catalog.
- **Local only, no login.** The server listens on this machine alone and answers only the tracker's own pages; what it sends over the network, and only when asked, is listed in `docs/network.md`, and what it defends against in `docs/threat-model.md`.
- **A finished edit's timeline stops where its film ends.** Clips an editor parked after the end of the exported film are left out of the composition and the signed record, a clip crossing the end is trimmed to it, and the Composition tab names each; a timeline shorter than the film gets a note too (D97). When the film's own length is not known, the composition runs to the end of the last clip and says so, in times rather than frames (D101).
- **A composite takes what its pieces declare.** A file with pieces placed into it, such as a photo with a plug-in's generative upscale placed back in, is proposed as Hybrid when a piece's own Content Credentials declare generative AI, where it was Unknown; for an existing project, `classify` proposes it again, and leaves a class a person set or confirmed as it is (D98).
- **Confirming source types quickly.** The Assets page's **Show** choice lists the files whose source type is not confirmed yet (a count of them sits beside "need a source type"), so a scan's proposals can be checked, selected and confirmed together with **Confirm as shown**. On an asset's page, **Confirm as shown** confirms its source type in one click, saved at once with its history and leaving the card's other unsaved changes alone, and **Undo** sets it back.
- **A new version of a finished edit carries its details.** **Add a finished edit** asks whether the file is a new version of an earlier edit (its next revision, or made from it) and copies that edit's public details, credits, statement, thumbnail and clip classes in the same step, making it "produced" unless you chose its kind; until an edit has a statement, its Statement tab offers the same copy. A form whose saved record changes underneath it (a copy, another tab) now follows it, keeping your unsaved edits and saying so (D99).
- **Signing set-up problems said plainly.** A certificate that is not where the settings point and one that does not read as a certificate are told apart, without showing the path, and the "Signs as" line is ready only when the creator's identity, if one is set up, can be used too. The Finished edits list puts the newest edit first. The button is **Sign**, beside the name of the copy it writes (`film.signed.v1.mp4`), where it said "Sign as v1", a number that counts signings of the cut, not versions of the film.
- **"Check it yourself" on the public page.** A visitor downloads the signed film, checks with one button that it is the same file (its SHA-256, worked out on their own device; the terminal commands sit in a fold), and follows a link to see what is signed into it, in Content Credentials Verify or C2PA Viewer; a page can name its own viewers (D100). Viewer links set their own underline, so a site's CSS reset cannot take it away. The viewer's header shows the tracker's logo, as in the app, and the page's own `byline` under it, in place of the `appName` line (D104).
- **Nested sequences are read through.** A sequence nested in the edit, as Premiere writes it into Final Cut Pro XML, is read clip by clip, nests inside nests too: its clips take part in the composition at the times they play in the film, and their files are sources of the signed film like any other, where the nest was one stretch of unknown origin and the files only inside it were left out of the record. A nest the file does not describe stays as before, with a note saying why. A timeline imported before is read this way after **Import again** (D103).
- **A trusted signature says where its trust comes from.** "Valid, on the C2PA trust list", beside "Valid, unrecognised issuer" for a certificate of your own, in the app as in the public record (D102). Project home names the newest signed copy by its file, so revisions that share a title are told apart.
- **Checkable releases.** Each release tag is signed with the maintainer's SSH key, and the files of a release are attested by the workflow that built them (`gh attestation verify`), with a CycloneDX SBOM and a `SHA256SUMS` file (D95).

[0.3.0]: https://github.com/Origen-Story/provenance-tracker/releases/tag/v0.3.0
