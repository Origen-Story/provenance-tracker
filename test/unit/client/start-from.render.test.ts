// Asking about the earlier version where it matters (D99), rendered to text:
// "Add a finished edit" asks whether the file is a new version of an earlier
// edit, and the Statement tab's form offers to copy the details from one
// until the edit has a statement. Which edits and which guess:
// earlier-edit.test.ts; what the server does: the start-from API tests.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type {
	AssetRecord,
	AssetSummary,
} from "../../../src/client/catalog/api.ts";
import {
	EarlierEditQuestion,
	NEW_FILM,
} from "../../../src/client/catalog/output/StartFrom.tsx";
import StatementTab from "../../../src/client/catalog/output/StatementTab.tsx";

const edit = (id: number, path: string) =>
	({
		id,
		displayTitle: path,
		file: { root: "media", path: `exports/${path}`, sha256: "", size: 0 },
		removedAt: null,
	}) as unknown as AssetSummary;
const earlier = [edit(7, "RoughCutV3.mp4"), edit(3, "Trailer.mp4")];

const text = (html: string) =>
	html
		.replace(/<[^>]+>/g, " ")
		.replace(/&#x27;/g, "'")
		.replace(/\s+/g, " ");
const noop = () => {};

function question(choice: string, suggested: number | null = 7) {
	return renderToStaticMarkup(
		createElement(EarlierEditQuestion, {
			fileName: "RoughCutV4.mp4",
			earlier,
			suggested,
			choice,
			onChoice: noop,
			as: "revision",
			onAs: noop,
			busy: false,
			onSubmit: noop,
			onBack: noop,
		}),
	);
}

describe("Add a finished edit: the question after the file", () => {
	it("asks, lists the earlier edits newest first with the name match chosen, and offers a new film", () => {
		const html = question("7");
		const t = text(html);
		expect(t).toContain("Is this a new version of an earlier finished edit?");
		expect(t.indexOf("RoughCutV3.mp4")).toBeLessThan(t.indexOf("Trailer.mp4"));
		expect(t).toContain("RoughCutV3.mp4 · same name, earlier version");
		expect(t).toContain("No, it's a new film");
		expect(html.match(/type="radio" name="earlier-edit"/g)).toHaveLength(3);
		expect(html).toMatch(
			/<input type="radio" name="earlier-edit" checked=""\/>RoughCutV3\.mp4/,
		);
	});

	it("asks revision or made from only when an earlier edit is chosen, and one button does it all", () => {
		const html = question("7");
		expect(text(html)).toContain("its next revision");
		expect(text(html)).toContain(
			"made from it (a vertical cut, a trailer, a transcode)",
		);
		expect(html).toMatch(
			/<button type="button"[^>]*>Make it a finished edit and copy the details<\/button>/,
		);

		const fresh = question(NEW_FILM);
		expect(text(fresh)).not.toContain("its next revision");
		expect(fresh).toMatch(
			/<button type="button"[^>]*>Make it a finished edit<\/button>/,
		);
	});

	it("chooses nothing without a name match, and the button says why it waits", () => {
		const html = question("", null);
		expect(html).not.toContain('checked=""');
		expect(html).toMatch(
			/<button type="button" aria-disabled="true"[^>]*>Make it a finished edit<\/button>/,
		);
	});
});

const output = (statements: unknown[] = []) =>
	({
		id: 12,
		fields: { public_title: "", is_output: true },
		statements,
		relationships: [],
		contents: [
			{
				signedCopy: false,
				places: [{ live: true, path: "exports/RoughCutV4.mp4" }],
			},
		],
		signatures: [],
	}) as unknown as AssetRecord;

function statementTab(asset: AssetRecord) {
	const client = new QueryClient();
	client.setQueryData(["catalog", "p1", "assets", { outputs: true }], {
		total: 3,
		assets: [...earlier, { ...edit(12, "RoughCutV4.mp4") }],
		byPosition: {},
	});
	return renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client },
			createElement(StatementTab, { projectId: "p1", asset }),
		),
	);
}

describe("the Statement tab's offer", () => {
	it("offers the copy at the top of the form while there is no statement", () => {
		const t = text(statementTab(output()));
		expect(t).toContain("Copy the details from an earlier version");
		expect(t.indexOf("Copy the details from an earlier version")).toBeLessThan(
			t.indexOf("Statement"),
		);
		expect(t).toContain("RoughCutV3.mp4 · same name, earlier version");
		expect(t).not.toContain("RoughCutV4.mp4 ·");
		expect(t).toContain("Copy its details");
	});

	it("offers nothing once the edit has a statement", () => {
		const t = text(
			statementTab(
				output([{ text: "Words.", author: "A. Maker", savedAt: "2026-12-05" }]),
			),
		);
		expect(t).not.toContain("Copy the details from an earlier version");
	});
});
