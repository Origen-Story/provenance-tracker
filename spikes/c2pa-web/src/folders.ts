// Item 5: the three ways a page can be given a folder. Each ends as the same
// list: a File and its path below the folder.

export interface Picked {
	file: File;
	/** Path below the picked folder's parent, e.g. "assets/clip.mp4". */
	path: string;
}

export const support = () => ({
	userAgent: navigator.userAgent,
	webkitdirectory: "webkitdirectory" in HTMLInputElement.prototype,
	showDirectoryPicker: "showDirectoryPicker" in window,
	showOpenFilePicker: "showOpenFilePicker" in window,
	showSaveFilePicker: "showSaveFilePicker" in window,
	dropGivesHandle: "getAsFileSystemHandle" in DataTransferItem.prototype,
	dropGivesEntry: "webkitGetAsEntry" in DataTransferItem.prototype,
	secureContext: isSecureContext,
});

/** From <input type="file" webkitdirectory>. */
export const fromInput = (list: FileList): Picked[] =>
	[...list].map((file) => ({
		file,
		path: file.webkitRelativePath || file.name,
	}));

/** From the File System Access API: a handle, read folder by folder. */
export async function fromHandle(
	dir: FileSystemDirectoryHandle,
	under = dir.name,
): Promise<Picked[]> {
	const out: Picked[] = [];
	for await (const entry of (
		dir as unknown as { values(): AsyncIterable<FileSystemHandle> }
	).values())
		if (entry.kind === "directory")
			out.push(
				...(await fromHandle(
					entry as FileSystemDirectoryHandle,
					`${under}/${entry.name}`,
				)),
			);
		else
			out.push({
				file: await (entry as FileSystemFileHandle).getFile(),
				path: `${under}/${entry.name}`,
			});
	return out;
}

/** From a folder dropped on the page, by handle or by the older entry API. */
export async function fromDrop(
	items: DataTransferItemList,
): Promise<{ by: string; files: Picked[] }> {
	const item = [...items].find((i) => i.kind === "file");
	if (!item) return { by: "nothing", files: [] };
	if ("getAsFileSystemHandle" in item) {
		const handle = await (
			item as unknown as {
				getAsFileSystemHandle(): Promise<FileSystemHandle | null>;
			}
		).getAsFileSystemHandle();
		if (handle?.kind === "directory")
			return {
				by: "FileSystemDirectoryHandle",
				files: await fromHandle(handle as FileSystemDirectoryHandle),
			};
	}
	const entry = item.webkitGetAsEntry();
	return {
		by: "FileSystemEntry",
		files: entry ? await fromEntry(entry) : [],
	};
}

async function fromEntry(entry: FileSystemEntry): Promise<Picked[]> {
	if (entry.isFile)
		return [
			{
				file: await new Promise<File>((ok, no) =>
					(entry as FileSystemFileEntry).file(ok, no),
				),
				path: entry.fullPath.replace(/^\//, ""),
			},
		];
	const reader = (entry as FileSystemDirectoryEntry).createReader();
	const out: Picked[] = [];
	for (;;) {
		// Handed out about 100 at a time, until an empty list.
		const some = await new Promise<FileSystemEntry[]>((ok, no) =>
			reader.readEntries(ok, no),
		);
		if (!some.length) return out;
		for (const e of some) out.push(...(await fromEntry(e)));
	}
}
