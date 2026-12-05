// The Media page's Scan folders panel, rendered to text in its three faces:
// no media folder yet, ready, and work running. The choices behind it are
// in import-steps.test.ts. Query answers are seeded, so nothing is fetched.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { Job, ProjectSummary } from "../../../src/client/catalog/api.ts";
import { ScanPanel } from "../../../src/client/catalog/media/Jobs.tsx";

const PROJECT = "p1";

const job = (over: Partial<Job>): Job => ({
	id: "j1",
	projectId: PROJECT,
	kind: "import",
	state: "done",
	startedAt: "2026-12-02T10:00:00.000Z",
	finishedAt: "2026-12-02T10:05:00.000Z",
	progress: null,
	result: null,
	error: null,
	...over,
});

const summary = (folders: number, counts: Record<string, number> = {}) =>
	({
		roots: Array.from({ length: folders }, (_, i) => ({
			id: i + 1,
			name: `media ${i + 1}`,
			folder: `D:\\media ${i + 1}`,
			status: "ok",
			inProject: false,
			note: "",
			warnings: [],
		})),
		counts: { needSourceType: 0, notConfirmed: 0, byRoot: {}, ...counts },
		lastRuns: [],
		runs: [],
	}) as unknown as ProjectSummary;

function render(
	folders: number,
	jobs: Job[],
	counts: Record<string, number> = {},
): string {
	const qc = new QueryClient({
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	});
	qc.setQueryData(["catalog", PROJECT, "jobs"], { jobs });
	qc.setQueryData(["catalog", PROJECT, "unfinished-runs"], { runs: [] });
	qc.setQueryData(["catalog", "machine"], { folderDialog: false });
	return renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client: qc },
			createElement(
				MemoryRouter,
				null,
				createElement(ScanPanel, {
					projectId: PROJECT,
					summary: summary(folders, counts),
				}),
			),
		),
	);
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ");

describe("ScanPanel", () => {
	it("with no media folder, is where the first one is added, with no scan button", () => {
		const html = render(0, []);
		expect(html).toContain('aria-labelledby="scan"');
		expect(html).toMatch(
			/<h2 id="scan"[^>]*>Add your first media folder<\/h2>/,
		);
		expect(html).toContain('id="new-folder"');
		expect(text(html)).toContain("Files stay where they are");
		expect(text(html)).toContain("copy or download new files into it");
		// No disabled button pointing somewhere else on the page.
		expect(html).not.toContain("Scan folders</button>");
		expect(text(html)).not.toContain("below");
	});

	it("when ready, puts the button first and the steps on one quiet line, with each step alone folded away", () => {
		const html = render(1, []);
		expect(html).toMatch(/<h2 id="scan"[^>]*>Scan folders<\/h2>/);
		expect(html).toMatch(/<button[^>]*>.*Scan folders<\/button>/);
		expect(html).toContain('aria-label="Steps of a scan"');
		expect(html).not.toContain('role="progressbar"');
		expect(html).toMatch(
			/<details[^>]*><summary[^>]*>.*Run one step<\/summary>/,
		);
		for (const n of [1, 2, 3]) expect(html).toContain(`Run step ${n} only`);
		expect(html).not.toContain('id="new-folder"');
	});

	it("after a finished scan, offers to rescan and says what it found", () => {
		const html = render(1, [
			job({
				result: {
					scan: { counts: { files: 3, newAssets: 2 } },
					extract: { contents: 3 },
					classify: { examined: 3, changed: 2 },
				},
			}),
		]);
		expect(html).toContain("Rescan folders</button>");
		expect(text(html)).toContain("Scan finished. 2 new files.");
		expect(text(html)).toContain("3 files looked at: 2 new");
		expect(text(html)).not.toContain("not confirmed yet");
	});

	it("after a finished scan, says what is left to do with the files, each with its own link", () => {
		const html = render(
			1,
			[job({ result: { scan: { counts: { files: 3 } } } })],
			{
				needSourceType: 1,
				notConfirmed: 2,
			},
		);
		const words = text(html).replace(/\s+/g, " ");
		expect(words).toContain("1 needs a source type.");
		expect(words).toContain("2 are not confirmed yet.");
		expect(html).toMatch(
			/href="\/catalog\/p1\/assets\?class=unknown"[^>]*>Review it</,
		);
		expect(html).toMatch(
			/href="\/catalog\/p1\/assets\?unconfirmed=1"[^>]*>Confirm them</,
		);
	});

	it("while a scan runs, shows each step in full with its progress, and Stop", () => {
		const html = render(1, [
			job({
				state: "running",
				finishedAt: null,
				progress: { step: "extract", done: 1, total: 4, file: "a.mov" },
			}),
		]);
		expect(html).toContain("Scanning…</button>");
		expect(html).toContain("Stop</button>");
		expect(html.match(/role="progressbar"/g)).toHaveLength(3);
		expect(html).toContain('aria-valuenow="25"');
		expect(html).not.toContain("Run one step");
	});
});
