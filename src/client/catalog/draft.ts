// A form's unsaved draft, kept beside the saved values it started from, so
// it follows the saved record when that changes underneath it: a copy from
// an earlier edit, a save in another tab, a refetch, a classify run. A field
// the person has not touched takes the new saved value; a field they have
// changed keeps their words, and the form says the saved value moved under
// it. Without this, a draft made once at mount differed from the newer saved
// record, showed "unsaved changes" no one made, and Save wrote the old values
// back. The rules are pure (followSaved), so they are tested without a page.

import { useState, type SetStateAction } from "react";

export type Values = Record<string, unknown>;

export interface DraftState<T extends Values> {
	/** The saved values the draft was last made from or brought up to. */
	base: T;
	draft: T;
	/** Fields the person changed whose saved value then changed too. */
	changedUnderneath: string[];
}

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

export function startDraft<T extends Values>(saved: T): DraftState<T> {
	return { base: saved, draft: saved, changedUnderneath: [] };
}

/**
 * Bring a draft up to newer saved values. Untouched fields follow them; a
 * field the person changed keeps their value, and is named in
 * changedUnderneath unless it already agrees with what is saved now.
 * @returns the same state when the saved values have not changed
 */
export function followSaved<T extends Values>(
	state: DraftState<T>,
	saved: T,
): DraftState<T> {
	const keys = Object.keys(saved);
	if (keys.every((k) => same(state.base[k], saved[k]))) return state;
	const draft: Values = { ...state.draft };
	const under = new Set(state.changedUnderneath);
	for (const k of keys) {
		if (same(state.base[k], saved[k])) continue;
		if (same(state.draft[k], state.base[k])) draft[k] = saved[k];
		else if (!same(state.draft[k], saved[k])) under.add(k);
	}
	return {
		base: saved,
		draft: draft as T,
		changedUnderneath: [...under].filter((k) => !same(draft[k], saved[k])),
	};
}

/** A person's change to the draft: a field put back to what is saved is no longer in question. */
export function editDraft<T extends Values>(
	state: DraftState<T>,
	next: SetStateAction<T>,
): DraftState<T> {
	const draft =
		typeof next === "function" ? (next as (d: T) => T)(state.draft) : next;
	return {
		...state,
		draft,
		changedUnderneath: state.changedUnderneath.filter(
			(k) => !same(draft[k], state.base[k]),
		),
	};
}

/** What a form says when the saved record changed under the person's edits. */
export function changedUnderneathWords(what: string): string {
	return `The saved ${what} changed while you were editing. Your unsaved changes are kept; Discard shows what is saved now.`;
}

/**
 * A form's draft of `saved` that follows it (followSaved). `reset` makes the
 * draft the saved values again, or the values given (a save's answer).
 */
export function useDraft<T extends Values>(saved: T) {
	const [state, setState] = useState(() => startDraft(saved));
	const current = followSaved(state, saved);
	// React's "adjust state while rendering": the next render sees the same
	// saved values, so followSaved returns its state as it is and this stops.
	if (current !== state) setState(current);
	return {
		draft: current.draft,
		setDraft: (next: SetStateAction<T>) =>
			setState((s) => editDraft(followSaved(s, saved), next)),
		reset: (to: T = saved) => setState(startDraft(to)),
		changedUnderneath: current.changedUnderneath,
	};
}
