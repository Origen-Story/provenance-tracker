// Item 4: parse a Premiere export in the browser with the app's own core
// package, and match its clips to the files picked.
import {
	basename,
	buildMatchIndex,
	matchClips,
	normalizePath,
	sourcesFromTimeline,
} from "@provenancetracker/core/timeline/match.js";
import { openTimeline } from "@provenancetracker/core/timeline/formats/index.js";
import type { Picked } from "./folders.ts";

interface Source {
	key: string;
	path: string;
	name: string;
}

/**
 * The picked file whose path ends most like the timeline's: "assets/a.mp4"
 * against "P:/film/assets/a.mp4" shares two parts. A page is never told a
 * file's full path, so this is the most a browser can compare by path.
 */
function bySuffix(source: Source, picked: Picked[]) {
	const want = normalizePath(source.path).split("/").reverse();
	let best = 0;
	let hits: Picked[] = [];
	for (const p of picked) {
		const have = normalizePath(p.path).split("/").reverse();
		let n = 0;
		while (n < have.length && n < want.length && have[n] === want[n]) n++;
		if (n > best) [best, hits] = [n, [p]];
		else if (n && n === best) hits.push(p);
	}
	return { parts: best, hits: best ? hits : [] };
}

export async function matchTimeline(xml: File, picked: Picked[]) {
	const t0 = performance.now();
	const text = (await xml.text()).replace(/^\uFEFF/, "");
	const timeline = openTimeline(text);
	const sequences = timeline.sequences();
	const parsed = timeline.parse({ sequence: 0 });
	const parseMs = Math.round(performance.now() - t0);
	const sources = sourcesFromTimeline(parsed) as Source[];

	// The app's matcher as it is. What it needs and a browser lacks: a file's
	// full path, and the size of the file at the timeline's path.
	const index = buildMatchIndex(
		picked.map((p) => ({
			ref: p.path,
			filename: p.file.name,
			filePath: null,
			originalFilePath: null,
			fileSize: p.file.size,
		})),
	);
	const asIs = [...(await matchClips(sources, index)).values()];
	const suffix = sources.map((s) => bySuffix(s, picked));
	const count = (list: string[]) =>
		list.reduce<Record<string, number>>((n, m) => {
			n[m] = (n[m] ?? 0) + 1;
			return n;
		}, {});
	return {
		xmlBytes: xml.size,
		parseMs,
		sequences: sequences.length,
		tracks: parsed.tracks.length,
		clips: parsed.tracks.reduce(
			(n: number, t: { clips: unknown[] }) => n + t.clips.length,
			0,
		),
		notes: parsed.notes.length,
		picked: picked.length,
		sources: sources.length,
		appMatcher: count(asIs.map((m) => m.method)),
		byPathEnding: count(
			suffix.map((s) =>
				!s.hits.length
					? "none"
					: s.hits.length > 1
						? "ambiguous"
						: s.parts > 1
							? "folder and name"
							: "name only",
			),
		),
		unmatched: sources
			.filter((_, i) => !suffix[i].hits.length)
			.map((s) => basename(s.path)),
		/** For comparing with the same parse in Node. */
		parsed,
	};
}
