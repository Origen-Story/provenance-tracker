import { describe, expect, it } from "vitest";
import {
	signAgainNote,
	signedCopyName,
} from "../../../src/client/catalog/output/sign-words.ts";

describe("the Sign step's words", () => {
	it("names the signed copy after the cut, numbered by signing", () => {
		expect(signedCopyName("exports/film-v3.mp4", 1)).toBe(
			"film-v3.signed.v1.mp4",
		);
		expect(signedCopyName("exports\\film-v3.mp4", 2)).toBe(
			"film-v3.signed.v2.mp4",
		);
		expect(signedCopyName("film.cut.mov", 1)).toBe("film.cut.signed.v1.mov");
	});

	it("falls back to the bare ending when the cut has no place", () => {
		expect(signedCopyName(null, 1)).toBe("…signed.v1");
	});

	it("says what signing again does", () => {
		expect(signAgainNote(1)).toBe(
			"Signing again later writes v2 and keeps this one.",
		);
		expect(signAgainNote(2)).toBe("The earlier signed copy stays as it is.");
		expect(signAgainNote(3)).toBe(
			"The earlier signed copies stay as they are.",
		);
	});
});
