// The provenancetracker.org page (D107): built into a temp folder, every
// address the page uses resolves, and every link into the repository names a
// file or folder that exists, so the page has no broken links when it ships.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSite, FONTS, IMAGES } from "../../../scripts/build-site.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const REPO = "https://github.com/Origen-Story/provenance-tracker";
let out;
let page;

beforeAll(async () => {
	out = await buildSite(mkdtempSync(path.join(os.tmpdir(), "pt-site-")));
	page = readFileSync(path.join(out, "index.html"), "utf8");
});
afterAll(() => rmSync(out, { recursive: true, force: true }));

const addresses = (html) =>
	[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);

describe("the site, built", () => {
	it("draws the logo into the page", () => {
		expect(page).not.toContain("<!-- logo -->");
		expect(page).toContain('aria-label="Provenance Tracker"');
	});

	it("has every file the page and its script use", () => {
		const own = addresses(page).filter(
			(a) => a.startsWith("/") && !a.startsWith("/_vercel/"),
		);
		const script = readFileSync(path.join(out, "site.js"), "utf8");
		const used = [
			...own.filter((a) => a !== "/"),
			...[...script.matchAll(/"(\/[^"]+)"/g)].map((m) => m[1]),
		];
		expect(used.length).toBeGreaterThan(8);
		for (const a of used) expect(existsSync(path.join(out, a)), a).toBe(true);
		for (const [, file] of FONTS)
			expect(existsSync(path.join(out, "fonts", file))).toBe(true);
		for (const f of IMAGES)
			expect(existsSync(path.join(out, "images", f))).toBe(true);
	});

	it("has no placeholder text, and names the version it is about", () => {
		expect(page).not.toMatch(/lorem ipsum|placeholder/i);
		const { version } = JSON.parse(
			readFileSync(path.join(ROOT, "package.json"), "utf8"),
		);
		expect(page).toContain(`Version ${version}.`);
	});

	it("gives a shared link a picture that is there, by its whole address", () => {
		const image = page.match(/property="og:image"\s+content="([^"]+)"/)[1];
		expect(image).toMatch(/^https:\/\/provenancetracker\.org\/images\//);
		expect(existsSync(path.join(out, new URL(image).pathname))).toBe(true);
	});

	it("has a section for every address within the page", () => {
		for (const a of addresses(page).filter((x) => x.startsWith("#")))
			expect(page, a).toContain(`id="${a.slice(1)}"`);
	});

	it("links into the repository only where a file or folder exists", () => {
		const repo = addresses(page).filter((a) => a.startsWith(REPO));
		expect(repo.length).toBeGreaterThan(5);
		for (const a of repo) {
			const rest = a.slice(REPO.length).split("#")[0];
			const m = rest.match(/^\/(?:blob|tree)\/main\/(.+)$/);
			if (m) expect(existsSync(path.join(ROOT, m[1])), a).toBe(true);
			else expect(["", "/issues"], a).toContain(rest);
		}
	});

	it("goes nowhere but https, this site, and its contact address", () => {
		for (const a of addresses(page))
			expect(
				a.startsWith("/") ||
					a.startsWith("#") ||
					a.startsWith("https://") ||
					a === "mailto:hello@provenancetracker.org",
				a,
			).toBe(true);
	});

	it("serves the viewer as it is in this checkout, and the demo record unchanged", () => {
		expect(
			readFileSync(path.join(out, "provenance", "src", "viewer.js"), "utf8"),
		).toBe(
			readFileSync(path.join(ROOT, "public-viewer/src/viewer.js"), "utf8"),
		);
		const record = JSON.parse(
			readFileSync(
				path.join(out, "record", "tracker-demo-v3.signed.v2.provenance.json"),
				"utf8",
			),
		);
		expect(record.format).toBe("provenance-tracker.public-export");
		expect(record.formatVersion).toBe(3);
	});
});

describe("Vercel's build filter (vercel.json ignoreCommand)", () => {
	const config = JSON.parse(
		readFileSync(path.join(ROOT, "vercel.json"), "utf8"),
	);
	const watched = config.ignoreCommand
		.split(" -- ")[1]
		.split("||")[0]
		.trim()
		.split(/\s+/);
	const covered = (p) => watched.some((w) => p === w || p.startsWith(`${w}/`));

	// Vercel skips the build on exit 0 and builds on exit 1; anything else fails
	// the deployment. Git exits 128 for a commit that isn't in Vercel's shallow
	// clone, as after a force push. Windows may have no sh on its path.
	const run = (previous) =>
		spawnSync("sh", ["-c", config.ignoreCommand], {
			cwd: ROOT,
			env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previous },
		}).status;
	it.skipIf(spawnSync("sh", ["-c", "exit 0"]).status !== 0)(
		"skips when nothing changed, and builds when the last deployed commit is missing",
		() => {
			expect(run("HEAD")).toBe(0);
			expect(run("1".repeat(40))).toBe(1);
		},
	);

	it("watches every path it names, and the build script and itself", () => {
		for (const w of watched)
			expect(existsSync(path.join(ROOT, w)), w).toBe(true);
		expect(watched).toContain("scripts/build-site.mjs");
		expect(watched).toContain("vercel.json");
	});

	it("covers every repository path the build script reads", () => {
		// from("a", "b", f) → "a/b": the literal arguments, up to the first
		// that isn't one. node_modules is left out on purpose (site/README.md).
		const script = readFileSync(
			path.join(ROOT, "scripts/build-site.mjs"),
			"utf8",
		);
		const inputs = [...script.matchAll(/\bfrom\(([^)]*)\)/g)]
			.map((m) => {
				const parts = [];
				for (const arg of m[1].split(",").map((s) => s.trim())) {
					const lit = arg.match(/^"([^"]+)"$/);
					if (!lit) break;
					parts.push(lit[1]);
				}
				return parts.join("/");
			})
			.filter((p) => p && !p.startsWith("node_modules"));
		expect(inputs.length).toBeGreaterThan(5);
		for (const p of inputs) expect(covered(p), p).toBe(true);
	});
});
