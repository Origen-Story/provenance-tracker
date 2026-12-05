// What the Sign step says about the copy it will write. The number counts
// signed copies of this cut (v1, v2…), not the film's versions, so the words
// name the whole file rather than a bare "v1" beside the button.

/** The signed copy's file name: the cut's, with ".signed.v<N>" before the extension (as the server names it). */
export function signedCopyName(cutPath: string | null, next: number): string {
	const file = cutPath ? (cutPath.split(/[\\/]/).pop() ?? "") : "";
	if (!file) return `…signed.v${next}`;
	const dot = file.lastIndexOf(".");
	return dot > 0
		? `${file.slice(0, dot)}.signed.v${next}${file.slice(dot)}`
		: `${file}.signed.v${next}`;
}

/** The sentence beside the Sign button, after the file name. */
export function signAgainNote(next: number): string {
	return next === 1
		? "Signing again later writes v2 and keeps this one."
		: next === 2
			? "The earlier signed copy stays as it is."
			: "The earlier signed copies stay as they are.";
}
