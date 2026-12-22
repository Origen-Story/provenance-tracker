# Provenance Tracker

A local web tool that records where the material in a film came from (camera, archive, AI generation, AI enhancement) and signs the finished edit with C2PA Content Credentials that say so, clip by clip.

Website: [provenancetracker.org](https://provenancetracker.org)

## See it

The [tracker demo film](https://provenancetracker.org/#demo) was made with this tool and signed by it. The website plays it beside its public record. The screens below are from the film's own project.

**A project at a glance.** Every source file, by how it was made: how much generative AI is in the project's media.

![The Origin spectrum card: a bar split by origin, then counts for each. Captured 23 (22%), Digital, no generative AI 45 (43%), Enhanced 0, Hybrid 21 (20%), Generative AI 7 (7%), Unknown 8 (8%).](docs/images/readme/origin-spectrum.png)

**One source.** A Pixel camera clip. The tracker read the clip's own Content Credentials (signed by Pixel Camera, Google LLC), proposed its origin from them, and the origin was confirmed.

![The asset page of a Pixel clip: its kind and source type, the origin Captured proposed from what the file says and confirmed, and a side panel with its own Content Credentials, signed by Pixel Camera (Google LLC) and valid on the C2PA trust list, and its file details.](docs/images/readme/camera-clip.webp)

**The finished edit, read from its timeline.** What plays when in the picture and the audio, coloured by origin, with each origin's share of the film.

![The What plays when card: the film's player, paused at 1:16 on a Signed at capture card, above two lanes, Picture and Audio, striped by the origins playing at each moment, then tables of each origin's share of the picture and the audio, and a colour legend.](docs/images/readme/what-plays-when.webp)

**Before signing.** Which sources' own Content Credentials the signed film carries, and what each would reveal.

![The Choose what becomes public step: four sources with credentials of their own (the cut itself, a Pixel clip, an ElevenLabs sound and an Adobe Firefly video), what each one's credentials reveal, and a Keep in or Leave out choice for each.](docs/images/readme/choose-what-becomes-public.png)

## What it does

1. **A project is a folder.** Its catalog is one SQLite file inside it (`.provenancetracker/catalog.sqlite`), so the folder can be copied, archived or moved whole. Media folders can be inside it or on other drives.
2. **Records every file** in the media folders by its SHA-256: new files, moves, re-renders (a new version of the same asset) and duplicates.
3. **Reads what each file says**: ExifTool metadata, embedded C2PA manifests, PNG text, `.xmp` and `.c2pa` sidecars, and the generation details of AI platforms (prompt, model, seed).
4. **Classifies each asset** by how it was made (captured, generated, enhanced, composite, ...), from what its file says. Every class a person sets or confirms is kept in the history.
5. **Reads the edit's timeline** (Final Cut Pro XML from Premiere or Resolve), matches each clip to its asset, and works out the film's composition moment by moment.
6. **Signs a new copy of the finished edit**, with every asset it uses as an ingredient, its class and when it plays, a thumbnail you pick, and your creator statement; and signs source files into `.c2pa` sidecars.
7. **Exports a public record** of a signed copy (`<name>.provenance.json`) that the [public viewer](public-viewer/README.md) shows on any web page.

## Quick start

You need Node.js 24 and Git.

It runs on Windows, macOS and Linux. The tests run on all three in CI for every change, and `npm run tools:fetch` has pinned builds for Windows (x64), macOS (Intel and Apple silicon) and Linux (x64). Day-to-day use so far has been on Windows, which is why the examples below use Windows paths; on macOS or Linux, use your own.

```bash
git clone https://github.com/Origen-Story/provenance-tracker.git
cd provenance-tracker
npm ci

# the C2PA library's native binary, c2patool and the C2PA trust lists, pinned and checksum-verified
npm run tools:fetch

# Optional: a throwaway signing certificate, for trying signing out
npm run cert:generate

npm run dev
```

Open [http://localhost:5173](http://localhost:5173). A `.env` file is optional (see Environment).

### Try it on a sample project

To look around before using files of your own, run this after `npm ci` and `npm run tools:fetch`:

```bash
npm run sample
```

It makes a small finished project in a new temporary folder, with a throwaway certificate, and prints the address to open. It runs apart from your own projects and settings. [sample/README.md](sample/README.md) says what is in it and what to try.

## How to use

1. **Projects.** Set your name once (every change is recorded under it), then make a new project in a folder, or open a project folder that already has a catalog.
2. **Media.** Add the project's media folders: files stay where they are, and the tracker only records them. You can also copy files into one (dropped, chosen or downloaded). **Scan folders** finds the files in every media folder, reads them and suggests a source type for each. Run it again (**Rescan folders**) after adding or re-rendering files.
3. **Assets.** One list of the source media, filtered by kind, origin, and **Show**: all files, those that need a source type, or those whose source type is not confirmed yet (the scan's proposals, shown dashed). Select several to set their kind or source type at once, or press **Confirm as shown** to confirm the source types they show; after a scan, show the files not confirmed yet, select them all and confirm them in one go. Each asset's page holds its class (set it, or confirm it in one click with **Confirm as shown**, which saves at once and can be undone), credits, generation details, links to other assets, its files and versions, and what each file said.
4. **Finished edits.** Press **Add a finished edit** and choose the cut you exported (importing a timeline into a file makes it one too). If the project has finished edits already, say whether it is a new version of one of them, its next revision or made from it (a vertical cut, a trailer, a transcode), or a new film: a new version takes the earlier edit's public title, description, licence, credits, statement, thumbnail and clip classes, copied once in the same step. A file marked the wrong way is put right at the foot of its asset page. On a finished edit's page:
   - **Composition**: import the timeline (clips after the film's end are left out, and named); check each file is matched to the right asset, and give a clip a class of its own where it needs one. A re-export of the edit is imported again, and clip classes carry over. The edit's origin is worked out from the timeline; tick "I have checked the origin" once you have.
   - **Statement**: your words and the film's public title, beside exactly what will be signed. Until the edit has a statement, the top of the form offers to copy the details from an earlier version, if that was not done when it was added.
   - **Signing**: pick the thumbnail verifiers show (a JPEG or PNG from the project), and sign a new copy, `<name>.signed.v<N>.<ext>`, beside the cut. The cut itself is never changed.
   - **Export**: the public record of a signed copy, to download.
5. **Settings.** The project's name, its creator and identity link, and the certificate and key that sign it on this machine (kept in this machine's settings, never in the project, so they are entered once per machine).

To update a film: render the new cut **over the same file**, run Scan folders (it becomes a new version of the same finished edit), import the timeline again, check the statement, sign, and export.

To publish a signed film (where to host the signed file, recording where it is, the page link in the video's description), follow [docs/publishing.md](docs/publishing.md).

### Signing certificates

Signing needs a certificate and its private key, as PEM files. `npm run cert:generate` makes a throwaway pair in `./certs/` for trying it out; for real use, a CA-issued certificate. Enter their full paths on the project's Settings page (or with `npm run cli -- signing`). Signing runs through the C2PA library, with an optional time stamp from DigiCert; `npm run cli -- settings signing-engine c2patool` signs with the bundled `c2patool` instead. `npm run cert:generate -- --key-type es384|ps256|ed25519` makes a pair with another kind of key. To say who the creator is in every signed file (a CAWG identity, D55), set an identity certificate and key on the Settings page or with `npm run cli -- identity`; `npm run cert:generate -- --name "Your Name" <folder>` makes a test one.

**About the dev certificate.**

The generator produces a two-step chain (a self-issued root CA + an end-entity signing cert) because c2pa-rs rejects fully self-signed leaves. Signatures from this cert verify cryptographically but won't appear as "trusted publisher" on contentcredentials.org — so the tracker reports them as "Unchanged since signing, signer not verified". For production use a CA-issued cert.

A signature, from any certificate, shows that the file has not changed since it was signed and which certificate signed it. It does not show that what the file says is true (D106).

## Deployment notes

Provenance Tracker is a **local, single-user tool** with no login. What keeps it private is that only your own machine can reach it:

- The server listens on `127.0.0.1` only, and so does the Vite dev server. Another device on the same network cannot connect.
- The API answers only the tracker's own pages. A request whose `Host` is not this machine, that says `localhost` and comes from another machine, whose `Origin` is another page, or that the browser labels cross-site gets a 403. This stops a web page you happen to visit from driving the local API.
- The file preview serves image, video and audio files only, by their hash.

What this does and does not protect is set out in [docs/threat-model.md](docs/threat-model.md). What the tracker sends off your machine (a time-stamp request when signing, a file you ask it to download, and, only once you have allowed it, a request for Content Credentials a file keeps on the web) is listed in [docs/network.md](docs/network.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

For single-user local work, `npm run dev` (development) or `npm start` (production build served from `dist/`) is the intended usage pattern.

**Reaching it from another machine.** Not the intended use, and there is still no login, so you must add one. Run a reverse proxy that authenticates (nginx with basic auth, Cloudflare Access, Tailscale Serve) on the same machine as the tracker, serve it over HTTPS, and then:

- Leave `HOST` unset. The tracker keeps listening on `127.0.0.1` only, and the proxy connects to it there (`http://127.0.0.1:3001`). Nothing but the proxy can reach the API, so nothing gets past the proxy's login.
- Set `ALLOWED_HOSTS` to the host name people type, for example `tracker.example.net`. Without it every request under that name is refused. It names a host; it is not a password.
- Have the proxy pass the `Host` header through unchanged. The API compares it with `Origin`.

Setting `HOST` makes the tracker itself listen on the network, beside whatever proxy you run. Anyone who can reach port 3001 can then skip the proxy's login by sending a `Host` header you have allowed. Do it only when the proxy has to be on another machine, and let a firewall admit that machine alone. Some tools and containers set `HOST` for their own reasons; the tracker's first log lines say what it is listening on, and warn when that is more than this machine.

Never expose port 3001 directly to the internet.

## What gets extracted automatically

| Platform                        | What's extracted                                                                             | What you'll need to add        |
| ------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------ |
| **ComfyUI**                     | Full prompt, negative prompt, model, seed, steps, CFG, sampler, scheduler, dimensions, LoRAs | Description, generation date   |
| **MidJourney**                  | Full prompt, model version, seed, stylize, aspect ratio, C2PA timestamp                      | Description                    |
| **Magnific** (formerly Freepik) | C2PA manifest, digital source type (XMP)                                                     | Prompt, model, generation date |
| **Other**                       | EXIF data, file hash, dimensions                                                             | Most fields                    |

Adobe Firefly, ElevenLabs, Topaz Video AI and Topaz Gigapixel files are recognised too; each parser is one module under `packages/core/src/extraction/parsers/`. There is no Meta.ai parser: those files fall under "Other", and a digital source type in their XMP is still read by the classifier.

## Tech stack and layout

Node 24 with its built-in SQLite, TypeScript, Express 5, React 19, TanStack Query, Tailwind 4 and Vite. ExifTool and the C2PA library read files; the C2PA library signs them, with c2patool as a fallback.

```
packages/core/        # pure logic: the catalog format and its SQL, classification, timelines, manifests (no file access)
packages/core-node/   # what touches the machine: project folders, scanning, reading files, signing, the command line
src/server/           # the local API (/api) over the catalogs
src/client/           # the pages (src/client/catalog/)
public-viewer/        # static page section for a signed film's public record; see its README
spec/                 # the formats others rely on, with their schemas (spec/README.md)
docs/                 # architecture, decisions, threat model, network use
```

```bash
npm run dev              # the server and the pages, reloading on change
npm test                 # the tests, inside the repo guard
npm run lint && npm run typecheck
npm run cli -- help      # the command line (below)
```

## Command line

What the app does to a project, the command line does too, on the same catalog. See [D26](docs/decisions.md) and [D28](docs/decisions.md).

```bash
npm run cli -- settings person "Your Name"              # once per machine: the name your edits are recorded under
npm run cli -- init "D:\Projects\Film" --name "Film"     # a new project
npm run cli -- roots add footage "E:\Footage" --project "D:\Projects\Film"
npm run cli -- roots --project "D:\Projects\Film"        # the roots, and where each is on this machine
npm run cli -- scan --project "D:\Projects\Film"         # record every file: hashes, moves, new versions, duplicates
npm run cli -- extract --project "D:\Projects\Film"      # read what each file says: ExifTool, C2PA, PNG text, .xmp and .c2pa sidecars
npm run cli -- classify --dry-run --project "D:\Projects\Film"  # what each asset is, from what its file said; without --dry-run, record it
npm run cli -- signing --certificate "D:\keys\cert.pem" --key "D:\keys\key.pem"  # which certificate and key sign this project on this machine
npm run cli -- sign 12 --project "D:\Projects\Film"         # sign output 12: a new signed copy beside its file
npm run cli -- verify --hash --project "D:\Projects\Film"  # the catalog is sound and every file's bytes are unchanged
npm run cli -- show "E:\Footage\day 1\clip.mov"             # everything known about one file
```

A rescan reads only files that are new or changed; a moved file keeps everything known about it, and a drive that is not plugged in is skipped, never marked gone. Ctrl+C stops a scan cleanly.

Archiving a project, restoring it, or moving it to another computer: copy the project folder. Its catalog is inside it, in `.provenancetracker\`, and a root inside the project folder is recorded relative to it, so the copy finds those roots wherever it lands. A root outside the project folder (a footage drive, say) is placed per machine, in `%LOCALAPPDATA%\provenancetracker\settings.json` on Windows; on another computer point it at its folder there with `roots locate <name> <folder>`. `init` puts a `.gitignore` in `.provenancetracker\`, so a project folder that is also a git repository leaves the catalog out of git.

Restoring from an archive:

- Stop the tracker before you make the archive, so nothing writes to the catalog while it is copied, and keep everything in `.provenancetracker\` together.
- A zip keeps each file's modified time only to the nearest 2 seconds, so straight after unzipping, `verify --hash` reports every file as "same bytes, new modified time". Run `scan` once: it records the new times and changes nothing else. Then `verify --hash` should say "All good".
- On another computer, the signing certificate and key and your identity are not set for the project yet, since they belong to the machine: set them again with `signing` and `identity` before you sign.
- On a computer that still has the original folder, the restored copy opens only once you say it is where the project lives now (`--take-over` on the command line; the app asks), because this machine's signing set-up and media folders go with the project. To look at a copy and leave the original's set-up alone, give the copy a settings file of its own with the `PROVENANCETRACKER_SETTINGS` environment variable.

A project folder inside OneDrive, Dropbox, Google Drive, iCloud or Syncthing is refused: a sync client can corrupt the catalog while it is being written. Media roots there are allowed, with a warning.

## Environment

All optional. Put them in `.env` in the repository root, or in the environment:

| Variable        | Description                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`          | The server's port (default: 3001)                                                                                                  |
| `HOST`          | Address the server listens on (default: `127.0.0.1`, this machine only). Leave it unset, also behind a proxy; see Deployment notes |
| `ALLOWED_HOSTS` | Comma-separated host names the API answers to beside `localhost`, for a proxy that adds a login                                    |
| `APP_CONTACT`   | Email or URL sent in the User-Agent when the tracker downloads a file you asked for (default: the project's web address)           |
| `NODE_ENV`      | Set to `production` to serve the built pages from `dist/` (`npm run build`, then `npm start`)                                      |
| `LOG_LEVEL`     | Server log verbosity: `debug`, `info`, `warn`, `error` (default: `info`)                                                           |

## Contributing

How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md). Who decides: [GOVERNANCE.md](GOVERNANCE.md). Reporting a vulnerability: [SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License 2.0](LICENSE). Copyright 2026 Origen Story LLC.
