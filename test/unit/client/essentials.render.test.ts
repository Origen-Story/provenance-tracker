// An asset page's "How it was made" card, rendered to text: a proposal
// offers "Confirm as shown" beside its origin, a confirmed source type says
// so with an undo, and the old checkbox is gone. What the button does is in
// confirm-words.test.ts and catalog-api.test.ts.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { AssetRecord } from "../../../src/client/catalog/api.ts";
import Essentials from "../../../src/client/catalog/asset/Essentials.tsx";

const asset = (fields: Record<string, unknown>) =>
	({
		id: 7,
		fields: {
			kind: "produced",
			origin_class: "digitalCapture",
			origin_class_confirmed: false,
			origin_class_source: "camera_c2pa",
			origin_class_note: "",
			ai_assisted: false,
			...fields,
		},
		origin: "captured",
	}) as unknown as AssetRecord;

function render(fields: Record<string, unknown>): string {
	return renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client: new QueryClient() },
			createElement(Essentials, { projectId: "p1", asset: asset(fields) }),
		),
	);
}

const text = (html: string) =>
	html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the How it was made card", () => {
	it("offers a proposal's one-click confirm as a real button, its state in words", () => {
		const html = render({});
		expect(html).toMatch(
			/<button type="button"[^>]*>Confirm as shown<\/button>/,
		);
		expect(html).toMatch(/role="status"[^>]*>.*Not confirmed yet\./);
		expect(html).not.toContain('type="checkbox"');
		expect(text(html)).not.toContain("I have checked the source type");
	});

	it("says Confirmed, with an undo named for what it does", () => {
		const html = render({ origin_class_confirmed: true });
		expect(text(html)).toContain("Confirmed.");
		expect(html).toMatch(
			/<button type="button" aria-label="Undo: mark the source type as not confirmed yet"[^>]*>Undo<\/button>/,
		);
		expect(html).not.toContain("Confirm as shown");
	});

	it("offers nothing to confirm before there is a source type", () => {
		const html = render({ origin_class: "unknown", origin_class_source: "" });
		expect(text(html)).toContain("No source type yet: choose one above.");
		expect(html).not.toContain("Confirm as shown");
	});
});
