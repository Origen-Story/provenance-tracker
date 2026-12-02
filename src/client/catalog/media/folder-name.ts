// The name a new media folder gets when the person gives none: the folder's
// own name, made unique among the project's. The name is how the project
// refers to the folder on every machine; the path is only this machine's.

/** The last part of a path, Windows or POSIX; empty for a drive or "/". */
export function lastPart(folder: string): string {
	const parts = folder
		.trim()
		.split(/[\\/]+/)
		.filter((p) => p && !/^[A-Za-z]:$/.test(p));
	return parts.at(-1) ?? "";
}

export function nameFor(folder: string, taken: string[]): string {
	const base = lastPart(folder) || "media";
	const used = new Set(taken.map((t) => t.toLowerCase()));
	if (!used.has(base.toLowerCase())) return base;
	for (let n = 2; ; n++) {
		const name = `${base} ${n}`;
		if (!used.has(name.toLowerCase())) return name;
	}
}
