// Which earlier finished edits a new export can continue (D50, D60, D99), in
// the order they are offered, and the one its file name suggests. Pure, so
// the dialog's and the Statement tab's choices are tested without a page.

import { suggestEarlierEdit } from "@provenancetracker/core/files/edit-names.ts";
import type { AssetSummary } from "../api.ts";

/** The next revision of the earlier edit, or made from it (a vertical cut, a trailer, a transcode). */
export type EditRelation = "revision" | "made_from";

/** The file name at the end of a path, or "". */
export const fileNameOf = (path: string | undefined) =>
	path?.split("/").pop() ?? "";

/** The finished edits a new one can start from: not itself, not removed, newest first. */
export function earlierEdits(
	outputs: readonly AssetSummary[],
	selfId: number,
): AssetSummary[] {
	return outputs
		.filter((a) => a.id !== selfId && !a.removedAt)
		.sort((a, b) => b.id - a.id);
}

/**
 * The earlier edit whose file name matches this one's once versions are set
 * aside (files/edit-names.ts), or null: then nothing is chosen for the person.
 */
export function guessEarlier(
	fileName: string | undefined,
	earlier: readonly AssetSummary[],
): number | null {
	if (!fileName) return null;
	return suggestEarlierEdit(
		fileName,
		earlier.map((a) => ({ id: a.id, fileName: fileNameOf(a.file?.path) })),
	);
}

/** An earlier edit as the choice names it: its title, its file, and whether its name matches. */
export function earlierLabel(
	a: AssetSummary,
	suggested: number | null,
): string {
	const file = fileNameOf(a.file?.path);
	return `${a.displayTitle}${file && file !== a.displayTitle ? ` (${file})` : ""}${a.id === suggested ? " · same name, earlier version" : ""}`;
}
