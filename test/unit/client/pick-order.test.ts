// The order "Add a finished edit" offers the project's files in
// (output/pick-order.ts).

import { describe, expect, it } from "vitest";
import type { AssetSummary } from "../../../src/client/catalog/api.ts";
import { pickOrder } from "../../../src/client/catalog/output/pick-order.ts";

const file = (id: number, path: string | null) =>
	({
		id,
		file: path ? { root: "media", path, sha256: "", size: 0 } : null,
	}) as unknown as AssetSummary;

describe("the files offered as a finished edit", () => {
	it("puts videos first, then sound, then the rest, newest first in each", () => {
		const order = pickOrder([
			file(1, "a.png"),
			file(2, "cut-v1.mp4"),
			file(3, "mix.wav"),
			file(4, "cut-v2.mov"),
			file(5, null),
			file(6, "b.jpg"),
		]).map((a) => a.id);
		expect(order).toEqual([4, 2, 3, 6, 1, 5]);
	});
});
