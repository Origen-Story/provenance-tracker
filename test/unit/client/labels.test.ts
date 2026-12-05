import { describe, expect, it } from "vitest";
import {
	midSentence,
	SIGNED_STATUS,
} from "../../../src/client/catalog/labels.ts";

describe("midSentence", () => {
	it("lowers only the first letter, so C2PA keeps its capitals", () => {
		expect(midSentence(SIGNED_STATUS.valid)).toBe(
			"valid, on the C2PA trust list",
		);
		expect(midSentence(SIGNED_STATUS.unrecognised_issuer)).toBe(
			"valid, unrecognised issuer",
		);
		expect(midSentence("")).toBe("");
	});
});
