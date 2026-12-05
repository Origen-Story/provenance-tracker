// A form's draft follows the saved record when it changes underneath
// (src/client/catalog/draft.ts): the Statement tab after "Copy its details"
// showed a blank form with "5 unsaved changes", and Save would have written
// the blanks over the copy.

import { describe, expect, it } from "vitest";
import {
	changedUnderneathWords,
	editDraft,
	followSaved,
	startDraft,
} from "../../../src/client/catalog/draft.ts";

const blank = {
	text: "",
	author: "",
	organization: "",
	edited_with: "",
	public_title: "",
};
const copied = {
	text: "Made from two takes and a still.",
	author: "A. Maker",
	organization: "Example Studio",
	edited_with: "Example Editor",
	public_title: "The Film",
};
/** The fields whose draft differs from what is saved: what the save bar counts. */
const unsaved = (s: { draft: Record<string, unknown> }, saved: object) =>
	Object.entries(saved)
		.filter(([k, v]) => s.draft[k] !== v)
		.map(([k]) => k);

describe("a draft that follows the saved record", () => {
	it("an untouched form takes a copy saved underneath it, with nothing unsaved", () => {
		const after = followSaved(startDraft(blank), copied);
		expect(after.draft).toEqual(copied);
		expect(unsaved(after, copied)).toEqual([]);
		expect(after.changedUnderneath).toEqual([]);
	});

	it("keeps a person's edits, and names a field whose saved value changed under one", () => {
		let s = editDraft(startDraft(blank), (d) => ({
			...d,
			text: "My own words.",
		}));
		s = followSaved(s, copied);
		// Their words stay; the fields they did not touch follow the copy.
		expect(s.draft).toEqual({ ...copied, text: "My own words." });
		expect(unsaved(s, copied)).toEqual(["text"]);
		expect(s.changedUnderneath).toEqual(["text"]);
		// Putting it back to what is saved settles it.
		s = editDraft(s, (d) => ({ ...d, text: copied.text }));
		expect(s.changedUnderneath).toEqual([]);
	});

	it("an edit the saved record now agrees with is not in question", () => {
		let s = editDraft(startDraft(blank), (d) => ({
			...d,
			public_title: "The Film",
		}));
		s = followSaved(s, copied);
		expect(s.changedUnderneath).toEqual([]);
		expect(unsaved(s, copied)).toEqual([]);
	});

	it("an edit to another field is kept without a word", () => {
		let s = editDraft(startDraft(blank), (d) => ({ ...d, author: "B. Maker" }));
		s = followSaved(s, { ...blank, public_title: "The Film" });
		expect(s.draft).toMatchObject({
			author: "B. Maker",
			public_title: "The Film",
		});
		expect(s.changedUnderneath).toEqual([]);
	});

	it("is the same state while the saved values are the same, however they were built", () => {
		const s = startDraft(copied);
		expect(followSaved(s, { ...copied })).toBe(s);
	});

	it("compares values, not identity, for lists and flags", () => {
		const s = startDraft({ classes: ["a"], confirmed: false });
		expect(followSaved(s, { classes: ["a"], confirmed: false })).toBe(s);
		expect(followSaved(s, { classes: ["a"], confirmed: true }).draft).toEqual({
			classes: ["a"],
			confirmed: true,
		});
	});

	it("says what happened plainly", () => {
		expect(changedUnderneathWords("statement")).toBe(
			"The saved statement changed while you were editing. Your unsaved changes are kept; Discard shows what is saved now.",
		);
	});
});
