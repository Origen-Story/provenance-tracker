# Accessibility of the public viewer

The public viewer (`public-viewer/`) is what an audience sees, so it is held to WCAG 2.2 level AA (D96 in [decisions.md](decisions.md)). This page records the code-side check of Phase 9 (3 December 2026): what was checked, how, what was found and fixed, and what is left for a person with a real screen reader on the published film page. The tracker's own app (`src/client/`) is a local tool and was not part of this check.

The viewer is a plain reference: each website styles its own copy. A site that changes the colours (`--ptv-*`, `--pt-origin-*`) or the fonts takes on the contrast check for its own values; the numbers below are for the colours in `viewer.css`.

## How it was checked

- **Automated: axe-core 4.14.1** in headless Google Chrome 158.0.8127.89, driven by playwright-core 1.65.1. Both were installed in a scratch folder outside the repository, so the project has no new dependency. Rules: the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice` tags, with reduced motion on so the load animation does not skew colour readings. External requests (fonts) were blocked; the page fell back to system fonts.
- **States reached**, 17 in all: loading (the export request held open), two errors (export missing, export refused), the example record in the dark and light themes, the same with everything open (layers shown, a kind chosen, the source list, every fold and every source), format 1 and format 2 records (the test fixtures), a `<video>` with and without a caption file, and the file check in the browser: a copy of another size, one of the same size that does not match, one that matches, and a page reader (`readCredentials`) that fails, in both themes. The file-check states used a copy of the example export whose size and SHA-256 were set to a small made-up file; nothing was signed.
- **Keyboard**, scripted in the same browser: every Tab stop from the top of the page in order, its role and name, whether its focus ring is drawn and not clipped by a parent, and the keys each control answers to (arrows, Home and End on the timelines, Enter and Space on buttons and folds, Escape).
- **Contrast** of every text and state colour in both themes, worked out from `viewer.css` with the WCAG formula, including states axe never draws (hover, the tooltip, a pressed chip): 4.5:1 for text, 3:1 for large text, the focus ring and the origin colours against what they sit on (WCAG 1.4.11).
- **Reflow and text spacing** (1.4.10, 1.4.12): the page at 320 px wide, and with WCAG's text-spacing overrides, with everything open, measured for sideways scrolling and clipped text.
- **Forced colours** (Windows high contrast), emulated in Chrome with a dark and a light system scheme.

## What was found, and fixed

axe, before and after, as elements failing per rule summed over the states:

| Rule                   | Before                                                                                                                   | After |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----- |
| `color-contrast`       | 22 (light theme: the caution tone, 4.45:1, on every page with a caution result; the demo page's footer, 3.41:1)          | 0     |
| `page-has-heading-one` | 1 on every state (the demo page has no `h1`; the viewer is a section whose title is an `h2`, under the host page's `h1`) | 0     |

axe's `video-caption` stays "needs review" for a video given without captions: the viewer cannot know whether the film has any.

Found by the other checks, and fixed:

1. **The source bar's focus ring was invisible.** The bar clips its corners, which also cut off the ring of each coloured segment. The ring now sits inside the segment, light over dark so it shows on every colour (WCAG 2.4.7).
2. **The timelines were a `group` that took arrow keys.** A screen reader in browse mode keeps the arrow keys for itself, so they never reached the timeline. Each timeline is now a `slider` over the film's time, with its value as "0:18 of 1:36", its keys described, and what plays there still read out after each move. Its value is set when someone moves it or focuses it, not on every frame, so a focused timeline does not read the clock aloud while the film plays.
3. **The tooltip over the timeline could not be dismissed or hovered** (WCAG 1.4.13). Escape now closes it wherever focus is, and the pointer can move onto it without it going; over the other timeline it follows that timeline.
4. **Two light-theme colours were too faint.** The caution tone `#8f6a26` became `#8c6825` (4.60:1 on its card), and the "Digital, no generative AI" origin `#74ad90` became `#599777` (3.06:1 on the timeline track and 3.43:1 on the page, from 2.31:1 and 2.59:1). The demo page's footer takes the light theme's muted grey in the light theme.
5. **The page scrolled sideways at 320 px** when the source list was open: a source's "on screen · heard" times did not wrap, and the file picker was wider than the screen. Both now fit (WCAG 1.4.10).
6. **Forced colours emptied the strip.** High-contrast modes drop background colours, so the timeline, the source bar and every swatch disappeared, leaving the layer labels over blank rows. The origin colours are kept there now, the tracks get a system-colour border and the playhead the system's text colour.
7. **Things that changed without a word for a screen reader:** choosing a kind now says what it means (the explanation appears below the strip), "Copy" says the fingerprint was copied (or could not be), and the page says "Loading the provenance record…" until the record is drawn. A YouTube player that fails to load says so as an alert, like a record that fails.
8. **Links that open a new tab** (a source type's IPTC definition, the independent viewers in "Check it yourself") say so to a screen reader.
9. **Lists keep their role in Safari.** Safari drops the list role from a list whose bullets are styled away; the source list, the signature results and the steps now say `role="list"`.
10. **Captions for a `<video>`.** A page that plays its own video file had no way to give it captions (WCAG 1.2.2). `video.captions` takes WebVTT files, each `{ src, srclang, label }`; their addresses are checked like every other address the page passes, and the first is on by default. YouTube carries its own captions.
11. **The demo page** has a visually hidden `h1`, as a real page would have its own.
12. **Links lost their underline on a page with a CSS reset** (WCAG 1.4.1, found on the first site to embed the viewer, 5 Dec 2026). Links take the text colour, so the underline is what marks them, and the viewer relied on the browser's default one; Tailwind's preflight (`a { text-decoration: inherit }`) removes it. `viewer.css` now sets a solid underline in the text colour itself, thicker on hover; the download button stays without one.

The tests for these are in `test/unit/public-viewer/viewer.render.test.js` ("for keyboard and screen reader"), and for the underline in `test/unit/public-viewer/viewer.css.test.js`.

## Origins without colour

Every place an origin is named it is named in words, with the colour beside it: the legend chips, the source list and its filters, "Follow along", the tooltip, and the live read-out when a timeline moves. On the strip itself colour carries it, with three ways to tell kinds apart without colour:

- **Show layers** draws one row per origin, each labelled with its name, so where a kind plays reads by position.
- **Choosing a kind** in the legend dims everything else on the strip, so it reads by lightness, not hue.
- Unknown is always a hatch, and two kinds at once are diagonal stripes of both.

The origin colours are not told apart by lightness alone (contrast between any two runs from 1.03:1 to 2.21:1), and they need not be: the words are always one press away. The source bar above the list is a summary of the chips below it, which carry the names and counts, and those chips are also the larger targets for the same action (WCAG 2.5.8).

## Passed as found

Landmarks and headings (the title is an `h2`, the sections `h3`, the signature results `h4`); names and states on every control (`aria-pressed` on the kinds, `aria-expanded` on the layers and list buttons, native `<details>` folds that open with Enter and Space); the file input's label; live regions present before they change; an error said as an alert; a visible focus ring on everything else, at least 3:1 in both themes; no keyboard trap (55 Tab stops with everything open, in reading order); motion only when the visitor has not asked for less; all other text at 4.5:1 or more in both themes, including the tooltip and hover states.

## For the check by hand on the published page (Phase 9, part 2)

A script cannot hear a screen reader. Once the film's page is live, a person should go through it with:

- **NVDA with Firefox or Chrome on Windows**, and **VoiceOver with Safari** on a Mac or an iPhone. Listen for: each timeline announced as a slider, the arrows moving it in browse mode, and the moment read out once (not twice) after each move; a kind's meaning read when it is chosen; the result of checking a copy read when it appears; nothing chattering while the film plays.
- **The film's own captions**, on YouTube or as a WebVTT file passed to the viewer, and whether the film needs audio description (WCAG 1.2.5): both are the film's content, not the viewer's code.
- **The site's own colours and fonts.** A site that overrides the viewer's colours, or the page around it, needs the contrast check again with its values; axe in the browser's developer tools does it.
- **Zoom to 200 and 400 per cent** in the browser, and **Windows high contrast** for real rather than emulated.
- **A phone with its screen reader** (TalkBack or VoiceOver): the timelines take a swipe up or down as a slider does.
- **The YouTube player** is YouTube's; check only that it has a title and that the page around it can be reached without it.
