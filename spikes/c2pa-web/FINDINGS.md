# Can the tracker run in a browser with c2pa-web?

A spike, run on 15 December 2026. Nothing in the app was changed. The question: can the tracker's core features run entirely in a web browser, with no server and no file uploads, so that a browser version and a desktop version (Electron) could share one core?

**Short answer: mostly yes.** Reading credentials, hashing, parsing a Premiere timeline and signing all ran in a browser on real files, up to 12.8 GB. Three things limit what can be promised: the library's own way of making a sidecar fails on large video (there is a workaround, tested here), a browser gives weaker evidence when matching clips to files, and a web page is the wrong place to keep a real signing key.

| #   | Item                             | Result                                                                                           |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | Reading credentials              | **Works.** Same verdicts as the app                                                              |
| 2   | Files over 2 GB                  | **Partly works.** Reads 12.8 GB, but slowly, and Chrome 158 uses a lot of memory                 |
| 3   | Hashing                          | **Works.** About 225 MB/s, flat memory                                                           |
| 4   | Edit timeline                    | **Partly works.** Parsing is identical; matching rests on weaker evidence                        |
| 5   | Folder access                    | **Partly works.** One way works in every engine tested; the better one only in Chrome and Edge   |
| 6   | Signing                          | **Partly works.** Valid signatures, but large sidecars need our own code, and the key is exposed |
| 7   | One core for browser and desktop | **Works**, but the desktop app should keep c2pa-node                                             |

## What was used

- `@contentauth/c2pa-web` 0.17.3 (c2pa-rs 0.92.4), compared with the app's `@contentauth/c2pa-node` 0.12.1. Verified with c2patool 0.27.1 as well.
- Chrome 158, Edge 159 and Firefox 158 as installed; Playwright's Firefox 159 and WebKit 27.2 builds; Electron 45.6.1 (Chromium 156). Browsers ran headless, driven by a script.
- Windows 11, Ryzen 9 3900X, 64 GB of memory, files on SSD and usually already in the system's file cache. A laptop will be slower.
- **Safari itself was not tested.** WebKit on Windows is the nearest thing to it, and is not the same.
- Memory is the peak private memory of all the browser's processes added together, which overstates it slightly. An idle Chrome is about 230 MB, and Firefox about 800 MB.
- Runs marked ≈ overlapped with another run, so their times are approximate.

An earlier check (D61 in `docs/decisions.md`) read one 354 MB film with c2pa-web 0.16.1; this goes further.

The brief named `src/server/lib/extraction/c2pa.js`. That file is gone; the app now reads credentials in `packages/core-node/src/extract/c2pa-library.ts`, and that is what was compared.

## 1. Reading: works

| File                                | Size    | App (c2pa-node) | Browser (Chrome) | Differences |
| ----------------------------------- | ------- | --------------- | ---------------- | ----------- |
| Pixel 10 Pro clip                   | 7.1 MB  | Trusted, 31 ms  | Trusted, 119 ms  | None        |
| Pixel 10 Pro clip                   | 1.73 GB | Trusted, 1.1 s  | Trusted, 9.4 s   | None        |
| Premiere Pro export                 | 367 MB  | Valid, 0.6 s    | Valid, 3.0 s     | One code    |
| Adobe Firefly image                 | 1.6 MB  | Valid, 18 ms    | Valid, 111 ms    | None        |
| Finished film signed by the tracker | 367 MB  | Valid, 0.4 s    | Valid, 3.2 s     | One code    |

The Pixel clips do have manifests, so no sample files were needed. Edge, Firefox, WebKit and Electron were each given the small Pixel clip, the Premiere export, the image and a 2.14 GB video, and matched the app in the same way.

- **The one code** is an informational note, `assertion.bmffHash.additionalExclusionsPresent`, which c2pa-node reports and c2pa-web does not. It matches a fix listed in c2pa-rs 0.92.3, so it looks like a version difference, not a browser one. The verdict is unaffected.
- **Use `json()`, not `manifestStore()`.** `manifestStore()` drops fields whose value is `null`; `json()` keeps them, as the app's reader does.
- **No sidecar reading.** c2pa-web cannot check a `.c2pa` sidecar against its media file. The app does this today.
- **Reading is not always silent.** In a Chrome run that read the finished film and signed two small files, the page requested `https://connected-identities.identity.adobe.com/.well-known/did.json`. The film's credentials name that Adobe address as the issuer of an identity, so the library was most likely checking it; the run was not split up to prove which step asked. No media was sent, but Adobe's server sees the request. The code is in c2pa-rs, which the app shares, so **the app probably does this too; that was not tested**, and `docs/network.md` does not mention it.

**For the grant:** "reads Content Credentials in the browser, and your files never leave your device" is supported. "Makes no network requests" is not.

## 2. Large files: partly works

c2pa-web refuses files over 1 GB by default (`AssetTooLargeError`). The limit is a documented setting, `maxSizeInBytes`, and raising it works.

| File     | App     | Chrome 158      | Edge 159      | Firefox 158   | Electron 45   |
| -------- | ------- | --------------- | ------------- | ------------- | ------------- |
| 2.14 GB  | 1.1 s   | 11 s, 1.7 GB    | 11 s, 0.7 GB  | ≈12 s, 1.1 GB | 11 s, 1.5 GB  |
| 6.40 GB  | 3.2 s   | 31–33 s, 3.7 GB | ≈31 s, 0.7 GB | ≈36 s, 1.1 GB | 33 s, 3.5 GB  |
| 12.80 GB | refused | 63 s, 6.6 GB    | ≈63 s, 0.7 GB | ≈71 s, 1.0 GB | 135 s, 5.5 GB |

WebKit read the 2.14 GB file in ≈21 s; its memory was not measured.

- **The file is not loaded whole**, but in Chrome 158 and Electron 45 memory climbs to about half the file's size. It is the browser, not the library: a bare script reading the same file the same way, and keeping nothing, peaked at 7.5 GB in Chrome and 1.1 GB in Edge. Edge 159 stays flat, which suggests Chromium 159 fixes it. **Chrome 159 was not tested.**
- Reading takes about 10 times as long as in the app.
- **The app has a limit of its own.** c2pa-node refuses files over 10 GB, and the app does not raise it, so the 12.8 GB file could not be read there.

The files over 2 GB were real Pixel footage, copied end to end and signed with a test certificate.

**For the grant:** say "multi-gigabyte video", not "any size", and don't quote a memory figure. An 8 GB laptop was not tested.

## 3. Hashing: works

SHA-256, in Chrome. Every digest equalled Node's.

| Method                                   | File     | Speed    | Peak memory  |
| ---------------------------------------- | -------- | -------- | ------------ |
| hash-wasm, 16 MB at a time               | 2.14 GB  | 224 MB/s | 0.5 GB       |
| hash-wasm, 16 MB at a time               | 12.80 GB | 227 MB/s | 0.5 GB       |
| The public viewer's own JavaScript (D58) | 2.14 GB  | 117 MB/s | 0.6 GB       |
| Web Crypto, whole file at once           | 2.14 GB  | 749 MB/s | 4.5 GB       |
| Node, for comparison                     | 12.80 GB | 2.0 GB/s | not measured |

Edge reached 224 MB/s, Electron 197, Firefox ≈187, WebKit ≈151. Web Crypto is fastest but cannot hash in pieces, so it needs the whole file in memory.

**For the grant:** safe to promise. 100 GB of footage would take about 7.5 minutes at this speed.

## 4. Edit timeline: partly works

A 379 KB Premiere export (115 clips on 12 tracks, 29 source files) parsed in about 65 ms using the app's own `packages/core` code, with no changes and no Node APIs. The result was identical to Node's in Chrome, Edge, WebKit, Electron and Playwright's Firefox.

With the project folder picked (1,369 files), all 29 sources were matched, **but only by file name**, which the app's matcher scores 0.4 out of 1 and marks for review. A web page is never told a file's full path, and cannot open the path written in the timeline to compare size or hash. The app can do both.

Comparing the end of the path (`assets/clip.mp4`) also matched all 29, each to a single file. That is better evidence than the name alone, and would be a small addition to the matcher.

**For the grant:** promise "matches clips to your files, for you to confirm", not automatic or certain matching.

## 5. Folder access: partly works

| Browser     | `<input webkitdirectory>`      | File System Access API picker | Dropping a folder            |
| ----------- | ------------------------------ | ----------------------------- | ---------------------------- |
| Chrome 158  | Works                          | Present                       | Works, gives a folder handle |
| Edge 159    | Works                          | Present                       | Works, gives a folder handle |
| Firefox     | Works (Playwright's 159 build) | Not available                 | Older API present, not run   |
| Safari      | Not tested; works in WebKit    | Not in WebKit                 | Older API present, not run   |
| Electron 45 | Works                          | Present                       | Not run                      |

"Works" means the page received all 1,369 files with their paths inside the folder.

**A script chose the folders, so nobody has clicked through the dialogs.** The File System Access picker itself was not opened; its folder handle was tested by dropping a folder. Worth two minutes by hand.

`<input webkitdirectory>` gives a one-time, read-only list. Only the File System Access API can save a sidecar next to its video or remember the folder for next time. Elsewhere, a sidecar is a download.

**For the grant:** "works in all major browsers" needs a real Safari test first, and should say that saving beside the media needs Chrome or Edge.

## 6. Signing: partly works

All with a throwaway certificate, checked by both c2patool and c2pa-node. "Valid" here means intact and correctly signed; the signer is reported as untrusted, as a test certificate should be.

| What                                                         | Result                                           |
| ------------------------------------------------------------ | ------------------------------------------------ |
| Sign a 1.6 MB image                                          | Valid, 0.2 s, original credentials kept          |
| Sidecar by the library's own route, 242 MB video             | Valid, 18 s, 2.1 GB of memory                    |
| The same, 604 MB                                             | Valid, 45 s, 6.5 GB of memory                    |
| The same, 1.65 GB and 2.14 GB                                | **Crashes; no answer after 90 to 150 s**         |
| The same, 297 and 367 MB videos that already had credentials | **Invalid: the sidecar does not match the file** |
| Sidecar by our streamed route, 2.14 GB                       | Valid, 9.5 s, 0.5 GB of memory                   |
| The same, 6.40 GB                                            | Valid, 28 s, 0.5 GB of memory                    |
| The same, 1.73 GB Pixel clip with its own credentials        | Valid, 18 s, 1.5 GB, original credentials kept   |

The streamed route also gave valid results in Edge, Firefox, WebKit and Electron on the files run there. The video file is never written to. As a check, a sidecar tested against the wrong video was correctly rejected.

- **Why the library's route fails:** it builds a full copy of the video in WebAssembly memory, even for a sidecar.
- **The streamed route** (`src/bmff-hash.ts`, `src/sign.ts`): the page computes the video's hash in pieces, then has the library sign that hash against a tiny stand-in file. It relies on c2pa-rs keeping a hash it is given, which c2pa-web does not document for this use. An update could break it, so it needs its own tests, and is worth raising with the maintainers.
- **The `Signer` interface wants a finished signature package** (COSE, with the certificate chain inside), not only signature bytes. We had to write that (`src/cose.ts`, about 100 lines).
- **Not tested:** time stamps, which need a network service that accepts requests from a web page, and signing a full tracker manifest.

### The security risk

A page holding a key trusts every script on that page. A bad dependency, an injected script, a browser extension or a compromised host could copy the key file as it is read, or sign anything with it. Marking the key non-exportable in Web Crypto, as done here, stops later copying, but not misuse, and not a copy taken before the import. The page is also downloaded afresh, so one bad deployment reaches everyone.

Safer options, best first for this project:

1. **Sign in the desktop app**, with the key in the operating system's key store or on a hardware token.
2. **A remote signing service.** The page sends only the claim to be signed, never the video; the key stays in a hardware security module. This needs a server, sign-in, and someone to run it, so it is no longer "no server".

**For the grant:** don't promise signing with a person's own certificate in the browser. Promise that the browser version can prepare and check records, and that signing happens in the desktop app.

## 7. Shared core: works, but keep c2pa-node on the desktop

The same build, unchanged, ran in an Electron window with Electron's safe settings on (sandbox, context isolation, no Node in the page). Reading, hashing, matching and signing all worked, with the same verdicts. It must be served from a custom protocol, because the library fetches its WebAssembly.

So the desktop app does not _need_ c2pa-node, but it should use it. c2pa-node loaded without changes in Electron's main process and read the 6.40 GB file in 3.3 s, against 33 s for c2pa-web in the window. It also reads sidecars and keeps the key out of the page.

**What can be shared** is `packages/core`: the timeline code already runs in a browser as it is. These parts do not yet:

- `extraction/observation.ts` (Node's hashing), `extraction/png-text.ts` (Node's zlib and Buffer), and `catalog/paths.ts` and `manifest/build.js` (Node's path).
- The catalog, which is SQL run on Node's built-in SQLite. A browser would need a WebAssembly SQLite.
- **ExifTool and ffprobe**, both native programs. Reading camera and AI-platform metadata in a browser was not part of this spike, and is the largest open question: the tracker uses them to classify files that have no credentials.

**For the grant:** "one shared core, two versions" is fair. "The same features in both" is not.

## What to change in the application

| Safe to say                                         | Avoid                                          |
| --------------------------------------------------- | ---------------------------------------------- |
| Reads and checks Content Credentials in the browser | Makes no network requests                      |
| Files are never uploaded                            | Files of any size                              |
| Handles multi-gigabyte video (tested to 12.8 GB)    | Works on any computer (one fast PC was tested) |
| Reads a Premiere timeline and suggests matches      | Matches automatically                          |
| Tested in Chrome, Edge and Firefox                  | Works in Safari (not yet tested)               |
| Signs in the desktop app                            | Signs in the browser with your own certificate |
| One shared core                                     | The same features in both versions             |

## Recommendation

Put reading, checking, hashing, timeline import and a reviewable clip-matching step in the browser version, as a tool anyone can open without installing anything. Keep signing, sidecar checking, full metadata extraction (ExifTool), the project catalog and work on very large libraries in the desktop app, which should read and sign with c2pa-node and share `packages/core` with the browser version. Streamed sidecar signing works well enough in a browser to show as a demonstration with a test certificate, but not to offer with real keys. Before the application commits to more than that, test real Safari and an ordinary 8 GB laptop, and find out how much camera and AI-platform metadata a browser can read without ExifTool.

## Running it

The built page, test certificate, list of media and results stay outside the repository, in a folder named by `SPIKE_WORK` (see `run/work.ts`). The trust lists come from `npm run tools:fetch` at the repository root.

```bash
npm ci
npx vite                                            # the page, to use by hand
npx vite build --outDir "$SPIKE_WORK/site"          # the build the scripts run
node run/native.ts                                  # the app's own reading
node run/browsers.ts chrome read:pixel hashWasm:big2
node run/compare.ts chrome pixel                    # browser against app
node run/verify.ts chrome                           # check what was signed
```

Electron's program is not downloaded by `npm ci`, because install scripts are off: run `node node_modules/electron/install.js` first.
