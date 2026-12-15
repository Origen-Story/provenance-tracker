// Runs viewer.js itself, against a stand-in for the browser, and reads what
// it drew: the links it made and the words it used (D71). model.test.js
// covers each check on its own; this shows the page uses them.
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { installTinyDom } from "./helpers/tiny-dom.js";
import { mountViewer } from "../../../public-viewer/src/viewer.js";
import {
	FILM_UNCHANGED,
	RECORD_NOTE,
	SIGNATURE_SHOWS,
} from "../../../public-viewer/src/model.js";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const example = () =>
	JSON.parse(
		readFileSync(
			path.join(ROOT, "public-viewer/example/example.provenance.json"),
			"utf8",
		),
	);
const PAGE = "https://example.org/films/morning-market";

let dom;
afterEach(() => dom?.restore());

async function draw(data, opts = {}) {
	dom = installTinyDom(PAGE);
	const viewer = await mountViewer(dom.root, { data, ...opts });
	const links = dom.root.querySelectorAll("a").map((a) => a.href);
	return { viewer, root: dom.root, links, text: dom.root.textContent };
}

describe("the viewer, drawn", () => {
	it("draws the example, and says the signature results are the record's account", async () => {
		const { viewer, text, links, root } = await draw(example());
		expect(viewer).not.toBeNull();
		expect(text).toContain("A Morning at the Market");
		expect(text).toContain(RECORD_NOTE);
		// The film's own word (D108): the content matched, as the record says.
		expect(text).toContain(FILM_UNCHANGED);
		// "Checks out" is kept for a check the page makes on a visitor's copy.
		expect(text).not.toContain("Checks out");
		// The signer is the certificate; the maker is the statement's word,
		// on a line of its own (D106).
		expect(text).toContain("by the certificate Example Studio.");
		expect(text).toContain(
			"The creator's statement says it was made by A. Example, Example Studio, edited in Premiere Pro.",
		);
		expect(text).toContain(SIGNATURE_SHOWS);
		// Who set each class, without opening the row.
		expect(text).toContain("set by the creator");
		expect(text).toContain("proposed by the tracker");
		// The certificate the record names, by its fingerprint (D72).
		expect(text).toContain("Signing certificate");
		expect(text.replaceAll(" ", "")).toContain(
			example().signer.certificateSha256,
		);
		expect(links).toContain(
			"https://media.example.org/films/morning-market.signed.v1.mp4",
		);
		// The two independent viewers, by default (D100).
		expect(links).toContain("https://verify.contentauthenticity.org/");
		expect(links).toContain("https://c2paviewer.com/");
		expect(links).not.toContain("https://contentcredentials.org/verify");
		// The example's own source types are linked.
		expect(
			links.filter((l) =>
				l.startsWith("http://cv.iptc.org/newscodes/digitalsourcetype/"),
			).length,
		).toBeGreaterThan(0);
		expect(text).toContain(
			'certutil -hashfile "morning-market.signed.v1.mp4" SHA256',
		);
		// The clock, with no video given.
		expect(root.querySelector(".ptv-clock")).not.toBeNull();
	});

	it("keeps the film's word off a film that did not match, and off the signer (D108)", async () => {
		const changed = example();
		changed.file = { status: "changed", hashVerified: false };
		expect((await draw(changed)).text).not.toContain(FILM_UNCHANGED);
		dom.restore();
		const trusted = example();
		trusted.signer = {
			...trusted.signer,
			status: "trusted",
			failures: [],
		};
		const { text } = await draw(trusted);
		expect(text.split(FILM_UNCHANGED)).toHaveLength(2);
		expect(text).toContain("Recorded as sound");
	});

	it("writes nothing where the theme switch would be when it is off", async () => {
		const { root } = await draw(example(), { themeToggle: false });
		expect(root.querySelector(".ptv-theme-toggle")).toBeNull();
		expect(root.textContent.startsWith("null")).toBe(false);
	});

	it("names the statement's author apart from the statement, with no dash", async () => {
		const { root } = await draw(example());
		expect(root.querySelector(".ptv-lede-by").textContent).toBe(
			"A. Example, Example Studio",
		);
	});

	it("folds the signature and the check under one button when the page asks (D108)", async () => {
		const plain = await draw(example());
		expect(plain.root.querySelector(".ptv-check-fold")).toBeNull();
		dom.restore();
		const { root } = await draw(example(), {
			signatureFold: {
				label: "Signature, and how to check it",
				beside: "Signer not verified.",
				notes: "A note from the page.",
			},
		});
		const fold = root.querySelector(".ptv-check-fold");
		expect(fold.querySelector(".ptv-signature")).not.toBeNull();
		expect(fold.querySelector(".ptv-verify")).not.toBeNull();
		expect(fold.textContent).toContain("A note from the page.");
		// What stays in view is outside the fold.
		expect(fold.textContent).not.toContain("Signer not verified.");
		expect(root.querySelector(".ptv-check-beside").textContent).toBe(
			"Signer not verified.",
		);
	});

	it("makes no link out of an address that is not one, wherever it comes from", async () => {
		const hostile = example();
		for (const i of hostile.ingredients)
			i.digitalSourceType = "javascript:alert(document.domain)";
		hostile.signedFile.url = "javascript:alert(1)";
		hostile.page.url = "data:text/html,<script>alert(1)</script>";
		const { links, text } = await draw(hostile, {
			download: { url: "javascript:alert(2)" },
			verifyUrl: "javascript:alert(3)",
			video: { youtubeId: 'x" onload="alert(4)', src: "javascript:alert(5)" },
		});
		expect(links.length).toBeGreaterThan(0);
		for (const link of links) expect(link).toMatch(/^https:\/\//);
		// The first independent viewer falls back to the usual one.
		expect(links).toContain("https://verify.contentauthenticity.org/");
		// With no download address left, the page says so instead of linking.
		expect(
			dom.root.querySelectorAll(".ptv-button").filter((b) => b.tagName === "A"),
		).toEqual([]);
		// A video id that is not one: the clock plays, and YouTube is not loaded.
		expect(dom.root.querySelector(".ptv-clock")).not.toBeNull();
		expect(dom.head.children).toEqual([]);
		expect(text).not.toContain("streams from YouTube");
	});

	it("takes the page's own download link when it is one", async () => {
		const { links } = await draw(example(), {
			download: { url: "/files/film.signed.mp4" },
		});
		expect(links).toContain("https://example.org/files/film.signed.mp4");
	});

	describe("Check it yourself (D100)", () => {
		const viewers = (root) =>
			root
				.querySelector(".ptv-viewer-links")
				.querySelectorAll("a")
				.map((a) => [
					a.textContent.replace(" (opens in a new tab)", ""),
					a.href,
				]);

		it("links the two independent viewers, in order, as plain links", async () => {
			const { root } = await draw(example());
			expect(viewers(root)).toEqual([
				[
					"Content Credentials Verify",
					"https://verify.contentauthenticity.org/",
				],
				["C2PA Viewer", "https://c2paviewer.com/"],
			]);
			for (const a of root
				.querySelector(".ptv-viewer-links")
				.querySelectorAll("a"))
				expect(a.getAttribute("rel")).toBe("noopener noreferrer");
			// Its own heading, apart from step 2's check.
			expect(root.textContent).toContain("See what’s signed into it");
			expect(root.textContent).not.toContain("Read its Content Credentials");
			// The line under the section's heading names the three steps.
			expect(root.textContent).toContain(
				"Download the signed film, confirm it is the same file, and see what’s signed into it.",
			);
			expect(root.textContent).not.toContain("confirm its Content Credentials");
		});

		it("takes the page's own viewers, keeps only usable ones, and lets verifyUrl set the first address", async () => {
			const { root } = await draw(example(), {
				verifyLinks: [
					{ name: "C2PA Viewer", url: "https://c2paviewer.com/" },
					{ name: "Bad", url: "javascript:alert(1)" },
					{ name: "", url: "https://example.net/" },
					{ name: "Ours", url: "/verify" },
				],
				verifyUrl: "https://verify.example.net/",
			});
			expect(viewers(root)).toEqual([
				["C2PA Viewer", "https://verify.example.net/"],
				["Ours", "https://example.org/verify"],
			]);
		});

		it("falls back to the usual viewers when the page's list has none it can use", async () => {
			const { root } = await draw(example(), {
				verifyLinks: [{ name: "Bad", url: "data:text/html,x" }],
			});
			expect(viewers(root).map(([name]) => name)).toEqual([
				"Content Credentials Verify",
				"C2PA Viewer",
			]);
		});

		it("checks a copy from a real button, says what the check does, and folds the terminal route", async () => {
			const { root } = await draw(example());
			const button = root
				.querySelectorAll("button")
				.find((b) => b.textContent === "Check the file you downloaded");
			expect(button).toBeDefined();
			expect(button.getAttribute("type")).toBe("button");
			// The browser's own file input is hidden; the button opens it.
			const input = root.querySelector(".ptv-file-input");
			expect(input.hidden).toBe(true);
			let opened = 0;
			input.click = () => opened++;
			button.listeners.find((l) => l.type === "click").fn();
			expect(opened).toBe(1);
			// What the check does, read with the button.
			const what = root.all.find(
				(el) => el.id === button.getAttribute("aria-describedby"),
			);
			expect(what.textContent).toBe(
				"Your browser compares its fingerprint with the one recorded when the film was signed. The file stays on your device.",
			);
			// The fingerprint and the commands sit in a fold after the check.
			const fold = root.querySelector(".ptv-terminal");
			expect(fold.tagName).toBe("DETAILS");
			expect(fold.querySelector("summary").textContent).toBe(
				"Check it in a terminal instead",
			);
			expect(fold.textContent.replaceAll(" ", "")).toContain(
				example().signedFile.sha256,
			);
			expect(fold.querySelector(".ptv-copy")).not.toBeNull();
		});

		it("answers a file of another size at once, naming it", async () => {
			const { root } = await draw(example());
			const input = root.querySelector(".ptv-file-input");
			input.files = [{ name: "holiday.mp4", size: 1234 }];
			await input.listeners.find((l) => l.type === "change").fn();
			const card = root
				.querySelector(".ptv-copy-status")
				.querySelector(".ptv-verdict-card");
			expect(card.querySelector(".ptv-file-name").textContent).toBe(
				"holiday.mp4",
			);
			expect(card.classList.contains("ptv-tone-bad")).toBe(true);
		});

		it("says nothing of reading Content Credentials when the page has no reader", async () => {
			const { root } = await draw(example());
			const check = root.querySelector(".ptv-copy-check");
			expect(check.textContent).not.toMatch(/Content Credentials/);
		});
	});

	it("does not put an odd file name into the commands a visitor is told to paste", async () => {
		const odd = example();
		odd.signedFile.fileName = "$(curl example.org|sh).mp4";
		const { text } = await draw(odd);
		expect(text).toContain(
			"certutil -hashfile <the file you downloaded> SHA256",
		);
		expect(text).toContain("shasum -a 256 <the file you downloaded>");
		expect(text).not.toContain('"$(curl');
		expect(text).toContain("Put the name of the file you downloaded");
	});

	// The accessibility check of Phase 9 (docs/accessibility.md).
	describe("for keyboard and screen reader", () => {
		const press = (el, type = "click") =>
			el.listeners.find((l) => l.type === type).fn({ key: "" });

		it("makes each timeline a slider over the film's time, with its keys described", async () => {
			const { root } = await draw(example());
			const sliders = root.all.filter(
				(el) => el.getAttribute("role") === "slider",
			);
			expect(sliders.map((s) => s.getAttribute("aria-label"))).toEqual([
				"Picture timeline, 10 sections",
				"Sound timeline, 7 sections",
			]);
			for (const s of sliders) {
				expect(s.getAttribute("tabindex")).toBe("0");
				expect(s.getAttribute("aria-valuemin")).toBe("0");
				expect(s.getAttribute("aria-valuemax")).toBe("96");
				expect(s.getAttribute("aria-valuetext")).toBe("0:00 of 1:36");
				const hint = root.all.find(
					(el) => el.id === s.getAttribute("aria-describedby"),
				);
				expect(hint.textContent).toMatch(/Left and right arrows/);
			}
			// The layer rows repeat the main timelines for the eye only.
			for (const row of root.querySelectorAll(".ptv-layer-track"))
				expect(row.getAttribute("aria-hidden")).toBe("true");
		});

		it("says a kind's meaning when it is chosen, and that the fingerprint was copied", async () => {
			const { root } = await draw(example());
			// The viewer's own live region, the last thing in it.
			const live = root.children.at(-1);
			expect(live.getAttribute("aria-live")).toBe("polite");
			press(root.querySelector(".ptv-chip"));
			expect(live.textContent).toMatch(/^Captured from real life: Recorded/);
			const copy = root.querySelector(".ptv-copy");
			const clipboard = Object.getOwnPropertyDescriptor(
				globalThis,
				"navigator",
			);
			Object.defineProperty(globalThis, "navigator", {
				value: { clipboard: { writeText: async () => {} } },
				configurable: true,
			});
			try {
				await press(copy);
			} finally {
				Object.defineProperty(globalThis, "navigator", clipboard);
			}
			expect(live.textContent).toBe("The fingerprint is copied.");
		});

		it("tells a screen reader which links open a new tab", async () => {
			const { root } = await draw(example());
			const outward = root
				.querySelectorAll("a")
				.filter((a) => a.getAttribute("target") === "_blank");
			expect(outward.length).toBeGreaterThan(0);
			for (const a of outward)
				expect(a.textContent).toMatch(/ \(opens in a new tab\)$/);
		});

		it("says the record is loading until it is drawn", async () => {
			dom = installTinyDom(PAGE);
			const fetchBefore = globalThis.fetch;
			let answer;
			globalThis.fetch = () =>
				new Promise((resolve) => {
					answer = resolve;
				});
			try {
				const mounting = mountViewer(dom.root, { exportUrl: "/film.json" });
				expect(dom.root.children[0].getAttribute("role")).toBe("status");
				expect(dom.root.textContent).toBe("Loading the provenance record…");
				answer({ ok: true, json: async () => example() });
				await mounting;
				expect(dom.root.textContent).not.toContain("Loading the provenance");
			} finally {
				globalThis.fetch = fetchBefore;
			}
		});

		it("gives a video the page's caption files, and only addresses it may use", async () => {
			const { root } = await draw(example(), {
				video: {
					src: "/films/market.mp4",
					captions: [
						{ src: "/films/market.en.vtt", srclang: "en", label: "English" },
						{ src: "javascript:alert(1)", srclang: "xx", label: "Bad" },
					],
				},
			});
			const tracks = root.querySelectorAll("track");
			expect(tracks.map((t) => t.getAttribute("src"))).toEqual([
				"https://example.org/films/market.en.vtt",
			]);
			expect(tracks[0].getAttribute("kind")).toBe("captions");
			expect(tracks[0].getAttribute("label")).toBe("English");
			expect(tracks[0].hasAttribute("default")).toBe(true);
		});
	});

	describe("the tracker's logo (D104)", () => {
		const head = (root) => root.querySelector(".ptv-head");

		it("reads as the tool's name, drawn from outlines, above the film's title", async () => {
			const { root } = await draw(example());
			const mark = head(root).querySelector(".ptv-wordmark");
			expect(mark.textContent).toBe("Provenance Tracker");
			const drawn = mark.querySelector("svg");
			expect(drawn.getAttribute("aria-hidden")).toBe("true");
			expect(drawn.getAttribute("viewBox")).toBe("0 0 952 73");
			expect(
				drawn
					.querySelectorAll("path")
					.map((p) => [
						p.getAttribute("class"),
						p.getAttribute("d").length > 500,
					]),
			).toEqual([
				["ptv-wordmark-strong", true],
				["ptv-wordmark-light", true],
			]);
			// The film's title stays the first heading, straight after the logo.
			const tags = head(root)
				.children.slice(0, 2)
				.map((c) => c.tagName);
			expect(tags).toEqual(["DIV", "H2"]);
			expect(root.all.findIndex((e) => /^H[1-6]$/.test(e.tagName))).toBe(
				root.all.indexOf(head(root).querySelector("h2")),
			);
		});

		it("draws the spectrum's five steps under it, with no step for Unknown", async () => {
			const { root } = await draw(example());
			const strip = head(root).querySelector(".ptv-logo-strip");
			expect(strip.getAttribute("aria-hidden")).toBe("true");
			expect(strip.children.map((s) => s.className)).toEqual(
				["captured", "digital", "assisted", "hybrid", "synthetic"].map(
					(id) => `ptv-logo-step ptv-logo-step-${id}`,
				),
			);
		});

		it("shows the page's byline as plain text, and nothing when it gives none", async () => {
			const given = await draw(example(), { byline: "  by Example Studio " });
			const line = head(given.root).querySelector(".ptv-byline");
			expect(line.tagName).toBe("P");
			expect(line.textContent).toBe("by Example Studio");
			dom.restore();

			for (const byline of [undefined, "", "   ", 42, { text: "x" }]) {
				const { root } = await draw(example(), { byline });
				expect(head(root).querySelector(".ptv-byline")).toBeNull();
				dom.restore();
			}
		});

		it("accepts the older appName and no longer shows it", async () => {
			const { root, text } = await draw(example(), {
				appName: "Some Studio Tracker",
			});
			expect(text).not.toContain("Some Studio Tracker");
			expect(head(root).querySelector(".ptv-wordmark").textContent).toBe(
				"Provenance Tracker",
			);
		});
	});

	it("shows an error in words, and draws nothing, for an export it cannot show", async () => {
		const endless = example();
		endless.film.durationSeconds = Infinity;
		const { viewer, root, text } = await draw(endless);
		expect(viewer).toBeNull();
		expect(text).toMatch(/length is not a number of seconds/);
		expect(root.children.length).toBe(1);
		expect(root.children[0].getAttribute("role")).toBe("alert");
	});
});
