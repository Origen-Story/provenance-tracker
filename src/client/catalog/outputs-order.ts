// Pure: the order of the Finished edits list.

/**
 * Newest first: an asset's id grows as files are added to the project, so
 * the latest export (usually the one being worked on) comes first.
 */
export function newestFirst<T extends { id: number }>(
	edits: readonly T[],
): T[] {
	return [...edits].sort((a, b) => b.id - a.id);
}
