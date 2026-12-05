// Which earlier finished edits a new export is offered, newest first, and the
// one its file name suggests (src/client/catalog/output/earlier-edit.ts).

import { describe, expect, it } from "vitest";
import type { AssetSummary } from "../../../src/client/catalog/api.ts";
import {
	earlierEdits,
	earlierLabel,
	guessEarlier,
} from "../../../src/client/catalog/output/earlier-edit.ts";

const edit = (id: number, path: string, over: Partial<AssetSummary> = {}) =>
	({
		id,
		displayTitle: path,
		file: { root: "media", path: `exports/${path}`, sha256: "", size: 0 },
		removedAt: null,
		...over,
	}) as unknown as AssetSummary;

describe("the earlier edits a new export can start from", () => {
	const outputs = [
		edit(3, "RoughCutV1.mp4"),
		edit(9, "Trailer.mp4"),
		edit(5, "RoughCutV2.mp4", { removedAt: "2026-12-01T00:00:00.000Z" }),
		edit(7, "RoughCutV3.mp4"),
	];

	it("leaves out itself and removed edits, newest first", () => {
		expect(earlierEdits(outputs, 7).map((a) => a.id)).toEqual([9, 3]);
	});

	it("suggests the newest edit of the same name, versions set aside, or none", () => {
		const earlier = earlierEdits(outputs, 0);
		expect(guessEarlier("RoughCutV4.mp4", earlier)).toBe(7);
		expect(guessEarlier("Interview.mp4", earlier)).toBeNull();
		expect(guessEarlier(undefined, earlier)).toBeNull();
	});

	it("names an edit by its title and file, and says when its name matches", () => {
		expect(earlierLabel(edit(7, "RoughCutV3.mp4"), 7)).toBe(
			"RoughCutV3.mp4 · same name, earlier version",
		);
		expect(
			earlierLabel(edit(3, "RoughCutV1.mp4", { displayTitle: "The Film" }), 7),
		).toBe("The Film (RoughCutV1.mp4)");
	});
});
