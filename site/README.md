# provenancetracker.org

The project's one-page site (decision D107): what Provenance Tracker is, with the demo film's public record in the [public viewer](../public-viewer/README.md). Its shape and look are decision D108.

| File         | What it is                                                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html` | The page. `<!-- logo -->` is replaced at build time by the wordmark and the strip.                                                                    |
| `site.css`   | Its look: a dark frame around a light page, the tracker's fonts and origin colours, and the viewer's layout on this page.                             |
| `site.js`    | Mounts the viewer on the demo record, with the film from YouTube.                                                                                     |
| `images/`    | The steps' screenshots, cropped from the README's (`docs/images/readme/`), and the link preview (1200 by 630), drawn from the demo record's timeline. |
| `record/`    | The demo film's public record, byte for byte as the tracker exported it. Prettier skips it.                                                           |

## Build and look at it

```bash
npm run site:build          # writes site/dist (gitignored)
npx serve site/dist
```

The build copies the viewer from `public-viewer/` in the same checkout, the fonts from `node_modules/@fontsource-variable/` and the tab icon from `src/client/public/`. `test/unit/site/build-site.test.js` builds it into a temp folder and checks its files and links.

## Hosting

On Vercel, from this repository. `vercel.json` at the repository's root sets the install (`npm ci --ignore-scripts`), the build (`npm run site:build`), the output (`site/dist`) and the headers, including the content security policy: scripts from the site and `www.youtube.com`, frames from `www.youtube-nocookie.com`, everything else from the site alone. Vercel Web Analytics is turned on in the project's settings; its script is served from the site's own address.

Vercel builds only when the site could have changed. `ignoreCommand` in `vercel.json` compares the commit with the last one Vercel deployed on that branch (or with its parent, on a branch's first deployment) and skips the build unless something the build reads changed: `site/`, `public-viewer/`, `scripts/build-site.mjs`, the tab icon or `vercel.json` itself. If git can't make the comparison, the build goes ahead. A change to the fonts' packages alone doesn't redeploy; it goes out with the next change to the site. A test checks that every folder the build script reads from is on that list, so a new input can't be left out.

## Changing the demo record

After the film is signed again and its record exported, copy the new `<name>.provenance.json` into `record/`, change the file name in `site.js` and in the `<noscript>` link of `index.html`, and rebuild. Draw `images/link-preview.png` again, since it shows the record's timeline. The record must stay byte for byte as exported.
