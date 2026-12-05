// What the asset page's Origin box says about confirming the source type,
// and what its one button does. Pure, so it is tested without a page.
//
// With the source type saved as it is, the button saves the confirmation at
// once, alone. With a new source type picked and not saved yet, confirming
// goes with the save, so the button only changes what the save will say.

export interface ConfirmState {
	/** The state in words, announced when it changes. */
	words: string;
	/** Whether the saved source type is confirmed (for the mark beside the words). */
	confirmed: boolean;
	action: {
		label: string;
		/** A fuller accessible name, starting with the label. */
		name?: string;
		/** "now": save the confirmation at once; "with-save": change the card's draft. */
		when: "now" | "with-save";
		to: boolean;
		look: "primary" | "quiet";
	} | null;
}

export function confirmState(s: {
	recordedClass: string;
	recordedConfirmed: boolean;
	draftClass: string;
	draftConfirmed: boolean;
}): ConfirmState {
	if (s.draftClass !== s.recordedClass)
		return s.draftConfirmed
			? {
					words: "Will be saved as confirmed.",
					confirmed: false,
					action: {
						label: "Save as not confirmed yet",
						when: "with-save",
						to: false,
						look: "quiet",
					},
				}
			: {
					words: "Will be saved as not confirmed yet.",
					confirmed: false,
					action: {
						label: "Confirm with the save",
						when: "with-save",
						to: true,
						look: "quiet",
					},
				};
	if (s.recordedConfirmed)
		return {
			words: "Confirmed.",
			confirmed: true,
			action: {
				label: "Undo",
				name: "Undo: mark the source type as not confirmed yet",
				when: "now",
				to: false,
				look: "quiet",
			},
		};
	if (s.recordedClass === "unknown")
		return {
			words: "No source type yet: choose one above.",
			confirmed: false,
			action: null,
		};
	return {
		words:
			"Not confirmed yet. It shows dashed, as a proposal, until a person confirms it.",
		confirmed: false,
		action: {
			label: "Confirm as shown",
			when: "now",
			to: true,
			look: "primary",
		},
	};
}
