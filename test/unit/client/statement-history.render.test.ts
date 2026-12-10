// Statement tab: earlier versions list (D75), rendered to text.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { AssetRecord } from "../../../src/client/catalog/api.ts";
import StatementTab from "../../../src/client/catalog/output/StatementTab.tsx";
import { when } from "../../../src/client/catalog/ui.tsx";

const text = (html: string) =>
	html
		.replace(/<[^>]+>/g, " ")
		.replace(/&#x27;/g, "'")
		.replace(/\s+/g, " ");

const makeAsset = (statements: AssetRecord["statements"]) =>
	({
		id: 12,
		fields: { public_title: "", is_output: true },
		statements,
		relationships: [],
		contents: [
			{
				signedCopy: false,
				places: [{ live: true, path: "exports/Cut.mp4" }],
			},
		],
		signatures: [],
	}) as unknown as AssetRecord;

function renderTab(statements: AssetRecord["statements"]) {
	const client = new QueryClient();
	client.setQueryData(["catalog", "p1", "assets", { outputs: true }], {
		total: 1,
		assets: [],
		byPosition: {},
	});
	return renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client },
			createElement(StatementTab, {
				projectId: "p1",
				asset: makeAsset(statements),
			}),
		),
	);
}

describe("Statement tab: earlier versions", () => {
	it("shows no earlier-versions list when there is zero or one statement", () => {
		expect(text(renderTab([]))).not.toContain("Earlier versions");
		expect(
			text(
				renderTab([
					{
						id: 1,
						text: "First draft.",
						author: "A. Maker",
						organization: "",
						editedWith: "",
						savedAt: "2026-12-01T10:00:00Z",
						savedBy: "Alice",
						savedByKind: "person",
					},
				]),
			),
		).not.toContain("Earlier versions");
	});

	it("lists earlier statements with who saved each and when", () => {
		const html = renderTab([
			{
				id: 3,
				text: "Newest statement.",
				author: "A. Maker",
				organization: "Studio",
				editedWith: "Premiere Pro 26.5",
				savedAt: "2026-12-03T12:00:00Z",
				savedBy: "Alice",
				savedByKind: "person",
			},
			{
				id: 2,
				text: "Second draft.",
				author: "B. Editor",
				organization: "",
				editedWith: "",
				savedAt: "2026-12-02T09:30:00Z",
				savedBy: "Bob",
				savedByKind: "person",
			},
			{
				id: 1,
				text: "Initial draft.",
				author: "A. Maker",
				organization: "",
				editedWith: "",
				savedAt: "2026-12-01T08:00:00Z",
				savedBy: "",
				savedByKind: "",
			},
		]);
		const t = text(html);
		expect(t).toContain("3 so far");
		expect(t).toContain("Earlier versions (2)");
		expect(t).toContain(`Saved ${when("2026-12-02T09:30:00Z")} by Bob`);
		expect(t).toContain("Second draft.");
		expect(t).toContain(`Saved ${when("2026-12-01T08:00:00Z")}`);
		expect(t).toContain("Initial draft.");
		// Newest appears in the textarea, not inside the earlier-versions list.
		const earlierSection = html.slice(html.indexOf("Earlier versions (2)"));
		expect(earlierSection).not.toContain("Newest statement.");
	});
});
