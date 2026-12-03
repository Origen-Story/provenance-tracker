// "What a verifier will see" rendered to text: a line to look at before
// signing carries a mark and words for a screen reader, not colour alone.
// The lines themselves are worked out in verifier-words.test.ts.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerifierView } from "../../../src/client/catalog/output/SigningTab.tsx";

const render = (lines: Array<{ text: string; warn?: boolean }>) =>
	renderToStaticMarkup(createElement(VerifierView, { lines }));

describe("what a verifier will see", () => {
	it("marks each line that needs a look, and says what gold means", () => {
		const html = render([
			{ text: "Signed by A. Maker." },
			{ text: "No signing certificate is set up.", warn: true },
		]);
		expect(html).toContain("Lines in gold need a look before you sign.");
		expect(html.match(/Needs a look: /g)).toHaveLength(1);
		expect(html).toMatch(
			/<svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span><span class="sr-only">Needs a look: <\/span>No signing certificate/,
		);
	});

	it("says nothing about gold when every line is fine", () => {
		const html = render([{ text: "Signed by A. Maker." }]);
		expect(html).not.toContain("Lines in gold");
		expect(html).not.toContain("Needs a look");
		expect(html).not.toContain("<svg");
	});
});
