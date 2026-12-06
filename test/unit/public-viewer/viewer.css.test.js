// The viewer's links take the text colour, so their underline is what marks
// them (WCAG 2.2 SC 1.4.1). A host page's CSS reset can remove the browser's
// default underline (Tailwind's preflight sets `a { text-decoration: inherit }`),
// so viewer.css must set it itself, and keep the download button without one.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const css = readFileSync(
	path.resolve(
		import.meta.dirname,
		"..",
		"..",
		"..",
		"public-viewer",
		"viewer.css",
	),
	"utf8",
).replace(/\/\*[\s\S]*?\*\//g, ""); // comments may quote CSS, braces and all

// The declarations of the rule whose selector list is exactly `selector`.
function rule(selector) {
	const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
	const found = blocks.filter(([, sel]) =>
		sel
			.split(",")
			.map((s) => s.trim())
			.includes(selector),
	);
	expect(found.length, `a rule for ${selector}`).toBeGreaterThan(0);
	return found.map(([, , body]) => body).join("\n");
}

describe("viewer.css links", () => {
	it("underlines a link itself, in the text colour, whatever the host page resets", () => {
		const a = rule(".ptv a");
		expect(a).toMatch(/text-decoration-line:\s*underline/);
		expect(a).toMatch(/text-decoration-color:\s*currentColor/);
		expect(a).toMatch(/color:\s*inherit/);
	});

	it("keeps the download button without an underline", () => {
		expect(rule(".ptv a.ptv-button")).toMatch(/text-decoration:\s*none/);
	});
});

// The logo's strip (D104): each of the five steps takes its origin colour,
// and forced colours (Windows high contrast) keeps them, as it keeps the
// timeline's own colours, while the wordmark takes the system's text colour.
describe("viewer.css logo", () => {
	const steps = ["captured", "digital", "assisted", "hybrid", "synthetic"];

	it("colours each step of the strip with its origin token, and none for Unknown", () => {
		for (const id of steps)
			expect(rule(`.ptv-logo-step-${id}`)).toMatch(
				new RegExp(String.raw`background:\s*var\(--pt-origin-${id}\)`),
			);
		expect(css).not.toMatch(/\.ptv-logo-step-unknown/);
	});

	it("keeps the strip's colours and shows the wordmark in forced colours", () => {
		const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
		const block = forced.slice(0, forced.indexOf("\n}") + 2);
		expect(block.length).toBeGreaterThan(30);
		const keeps = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
			([, sel, body]) =>
				sel
					.split(",")
					.map((s) => s.trim())
					.includes(".ptv-logo-step") &&
				/forced-color-adjust:\s*none/.test(body),
		);
		expect(keeps, "forced-color-adjust: none on .ptv-logo-step").toBeTruthy();
		expect(block).toMatch(/\.ptv-wordmark path\s*\{\s*fill:\s*CanvasText;/);
	});
});
