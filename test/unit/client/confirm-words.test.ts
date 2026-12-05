// The words and choices for confirming source types: the Assets page's Show
// choice (assets-show.ts) and the asset page's Origin box (confirm-state.ts).

import { describe, expect, it } from "vitest";
import {
	bulkDone,
	showOf,
	withShow,
} from "../../../src/client/catalog/assets-show.ts";
import { confirmState } from "../../../src/client/catalog/asset/confirm-state.ts";

const address = (s: string) => new URLSearchParams(s);

describe("the Assets page's Show choice", () => {
	it("reads what the address shows, keeping the old class=unknown links", () => {
		expect(showOf(address(""))).toBe("all");
		expect(showOf(address("class=unknown"))).toBe("need");
		expect(showOf(address("unconfirmed=1&position=synthetic"))).toBe(
			"unconfirmed",
		);
		expect(showOf(address("class=digitalCapture"))).toBe("all");
	});

	it("keeps an origin with Not confirmed yet, and clears it for Need a source type", () => {
		const from = address(
			"kind=archival&position=synthetic&offset=100&view=grid",
		);
		expect(withShow(from, "unconfirmed").toString()).toBe(
			"kind=archival&position=synthetic&view=grid&unconfirmed=1",
		);
		expect(withShow(from, "need").toString()).toBe(
			"kind=archival&view=grid&class=unknown",
		);
		expect(
			withShow(
				address("class=unknown&kind=archival"),
				"unconfirmed",
			).toString(),
		).toBe("kind=archival&unconfirmed=1");
		expect(
			withShow(address("unconfirmed=1&position=captured"), "all").toString(),
		).toBe("position=captured");
		// A class someone typed into the address is not the Show choice's to clear.
		expect(withShow(address("class=print"), "unconfirmed").toString()).toBe(
			"class=print&unconfirmed=1",
		);
	});

	it("says what a change to the selected files did", () => {
		expect(bulkDone(12, true)).toBe("Confirmed the source type of 12 files.");
		expect(bulkDone(1, true)).toBe("Confirmed the source type of 1 file.");
		expect(bulkDone(0, true)).toBe(
			"Those source types were confirmed already.",
		);
		expect(bulkDone(3, false)).toBe("Changed 3 files.");
	});
});

describe("the asset page's confirm button", () => {
	const saved = (cls: string, confirmed: boolean) => ({
		recordedClass: cls,
		recordedConfirmed: confirmed,
		draftClass: cls,
		draftConfirmed: confirmed,
	});

	it("confirms a proposal as shown, at once", () => {
		expect(confirmState(saved("digitalCapture", false))).toEqual({
			words:
				"Not confirmed yet. It shows dashed, as a proposal, until a person confirms it.",
			confirmed: false,
			action: {
				label: "Confirm as shown",
				when: "now",
				to: true,
				look: "primary",
			},
		});
	});

	it("says Confirmed, with an undo whose name says what it does", () => {
		const s = confirmState(saved("digitalCapture", true));
		expect(s).toMatchObject({ words: "Confirmed.", confirmed: true });
		expect(s.action).toMatchObject({ label: "Undo", when: "now", to: false });
		expect(s.action!.name!.startsWith(s.action!.label)).toBe(true);
	});

	it("offers nothing to confirm when there is no source type", () => {
		expect(confirmState(saved("unknown", false)).action).toBeNull();
	});

	it("leaves confirming to the save when a new source type is not saved yet", () => {
		const picked = {
			recordedClass: "digitalCapture",
			recordedConfirmed: false,
			draftClass: "trainedAlgorithmicMedia",
		};
		expect(confirmState({ ...picked, draftConfirmed: true })).toMatchObject({
			words: "Will be saved as confirmed.",
			action: { when: "with-save", to: false },
		});
		expect(confirmState({ ...picked, draftConfirmed: false })).toMatchObject({
			words: "Will be saved as not confirmed yet.",
			action: { when: "with-save", to: true },
		});
	});
});
