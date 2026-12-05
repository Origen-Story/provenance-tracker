import { describe, expect, it } from "vitest";
import { newestFirst } from "../../../src/client/catalog/outputs-order.ts";

describe("newestFirst", () => {
	it("puts the latest edit first and leaves the list it was given alone", () => {
		const given = [{ id: 31 }, { id: 33 }, { id: 108 }, { id: 87 }];
		expect(newestFirst(given).map((e) => e.id)).toEqual([108, 87, 33, 31]);
		expect(given.map((e) => e.id)).toEqual([31, 33, 108, 87]);
	});
});
