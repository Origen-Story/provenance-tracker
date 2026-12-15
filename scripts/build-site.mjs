#!/usr/bin/env node
// Builds the provenancetracker.org page (site/, D107) into an output folder:
// the page, its CSS and script, the public viewer as it is in this checkout,
// the three fonts from their packages, its images, the demo film's public
// record and the tab icon. Node built-ins only, no bundler:
// what is served is what is in the repository.
//
// Vercel rebuilds only when a path in vercel.json's ignoreCommand changed. A
// new input read here with from(...) must be on that list; the site's test
// checks it.
//
//   node scripts/build-site.mjs [outDir]     (default site/dist)

import {
	cpSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = (...p) => path.join(ROOT, ...p);

/** The fonts the page uses (D89: self-hosted, never fetched from Google). */
export const FONTS = [
	["chivo", "chivo-latin-wght-normal.woff2"],
	["inter", "inter-latin-wght-normal.woff2"],
	["jetbrains-mono", "jetbrains-mono-latin-wght-normal.woff2"],
];

/** The steps' screenshots, cropped from the README's, and the link preview (D108). */
export const IMAGES = [
	"step-1-project.webp",
	"step-2-confirm.webp",
	"step-3-edit.webp",
	"step-4-choose.webp",
	"link-preview.png",
];

/** The wordmark and the five-step strip, drawn from the viewer's own outlines (D104). */
async function logo() {
	const w = await import(
		pathToFileURL(from("public-viewer/src/wordmark.js")).href
	);
	const steps = ["captured", "digital", "assisted", "hybrid", "synthetic"]
		.map((id) => `<span class="logo-step logo-step-${id}"></span>`)
		.join("");
	return `<svg class="logo-word" viewBox="${w.WORDMARK_VIEWBOX}" role="img" aria-label="Provenance Tracker"><path d="${w.WORDMARK_STRONG}"/><path class="logo-light" d="${w.WORDMARK_LIGHT}"/></svg><span class="logo-strip" aria-hidden="true">${steps}</span>`;
}

export async function buildSite(out = from("site", "dist")) {
	rmSync(out, { recursive: true, force: true });
	mkdirSync(out, { recursive: true });
	const page = readFileSync(from("site", "index.html"), "utf8");
	if (!page.includes("<!-- logo -->"))
		throw new Error("site/index.html has no <!-- logo --> marker");
	writeFileSync(
		path.join(out, "index.html"),
		page.replace("<!-- logo -->", await logo()),
	);
	for (const f of ["site.css", "site.js"])
		cpSync(from("site", f), path.join(out, f));
	cpSync(from("site", "record"), path.join(out, "record"), {
		recursive: true,
	});
	// The viewer, unchanged, where its README says a page puts it.
	cpSync(from("public-viewer", "src"), path.join(out, "provenance", "src"), {
		recursive: true,
	});
	cpSync(
		from("public-viewer", "viewer.css"),
		path.join(out, "provenance", "viewer.css"),
	);
	for (const [pkg, file] of FONTS) {
		const dir = from("node_modules", "@fontsource-variable", pkg);
		cpSync(path.join(dir, "files", file), path.join(out, "fonts", file));
		cpSync(
			path.join(dir, "LICENSE"),
			path.join(out, "fonts", `${pkg}.LICENSE.txt`),
		);
	}
	for (const f of IMAGES)
		cpSync(from("site", "images", f), path.join(out, "images", f));
	cpSync(
		from("src", "client", "public", "favicon.svg"),
		path.join(out, "favicon.svg"),
	);
	return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const out = await buildSite(
		process.argv[2] ? path.resolve(process.argv[2]) : undefined,
	);
	console.log(`site built in ${path.relative(ROOT, out) || out}`);
}
