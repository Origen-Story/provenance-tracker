// Bringing files in: dropped or chosen from this computer, or downloaded
// from an address, into one of the project's media folders. Each is then
// imported (found, read, given a suggested source type) as a job. Files
// already somewhere in a media folder need no copying: Import finds them.

import { useRef, useState, type DragEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { media, type Placed, type Root } from "../api.ts";
import { FoldMark } from "../asset/Essentials.tsx";
import { Button, Problem, Select, TextField } from "../ui.tsx";
import { jobsKey } from "./Jobs.tsx";

/** Which media folder, and a folder inside it. */
function Where({
	roots,
	root,
	setRoot,
	folder,
	setFolder,
}: {
	roots: Root[];
	root: string;
	setRoot: (v: string) => void;
	folder: string;
	setFolder: (v: string) => void;
}) {
	return (
		<div className="space-y-3">
			<Select
				label="Copy them to"
				value={root}
				onChange={setRoot}
				options={roots.map((r) => ({
					value: r.name,
					label: r.folder ? `${r.name}: ${r.folder}` : r.name,
				}))}
			/>
			<TextField
				label="Folder inside it (optional)"
				value={folder}
				onChange={setFolder}
				placeholder="day 1/cards"
				hint="Made if it is not there. Use / between folders."
				mono
			/>
		</div>
	);
}

export function CopyIn({
	projectId,
	roots,
}: {
	projectId: string;
	roots: Root[];
}) {
	const here = roots.filter((r) => r.status === "ok");
	return (
		<section
			aria-labelledby="copy-in"
			className="bg-card-bg border border-border rounded-xl p-5.5 space-y-3"
		>
			<h2 id="copy-in" className="text-lg text-text-primary">
				Copy new files in
			</h2>
			{here.length === 0 ? (
				<p className="text-sm text-text-secondary">
					Add a media folder on this machine first: copied files go into one.
				</p>
			) : (
				<>
					<Upload projectId={projectId} roots={here} />
					<FromAddress projectId={projectId} roots={here} />
				</>
			)}
		</section>
	);
}

function UploadIcon() {
	return (
		<svg
			width="28"
			height="28"
			viewBox="0 0 28 28"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			aria-hidden="true"
			className="text-text-primary/75"
		>
			<path d="M14 18V5M9 10l5-5 5 5M5 19v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" />
		</svg>
	);
}

function Upload({ projectId, roots }: { projectId: string; roots: Root[] }) {
	const qc = useQueryClient();
	const [root, setRoot] = useState(roots[0].name);
	const [folder, setFolder] = useState("");
	const [over, setOver] = useState(false);
	const [placed, setPlaced] = useState<Placed[]>([]);
	const [note, setNote] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const send = useMutation({
		mutationFn: (files: File[]) =>
			media.upload(projectId, root, folder.trim(), files),
		onSuccess: (r) => {
			setPlaced(r.placed);
			setNote(r.note ?? "");
			qc.invalidateQueries({ queryKey: jobsKey(projectId) });
		},
	});
	const take = (list: FileList | null) => {
		const files = [...(list ?? [])];
		if (files.length) {
			setPlaced([]);
			setNote("");
			send.mutate(files);
		}
	};
	const drop = (e: DragEvent) => {
		e.preventDefault();
		setOver(false);
		if (!send.isPending) take(e.dataTransfer.files);
	};
	return (
		<div className="space-y-3">
			<div
				onDragOver={(e) => {
					e.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={drop}
				className={`border-2 border-dashed rounded-lg px-4 py-6.5 flex flex-col items-center gap-2 text-center ${over ? "border-accent bg-accent/5" : "border-border-strong"}`}
			>
				{send.isPending ? (
					<p className="text-sm text-text-secondary">
						Copying the files into the project…
					</p>
				) : (
					<>
						<UploadIcon />
						<span className="text-sm font-semibold text-text-primary">
							Drop files here
						</span>
						<span className="text-[13px] text-text-secondary">
							or{" "}
							<button
								type="button"
								className="link text-[13px] font-semibold"
								onClick={() => input.current?.click()}
							>
								choose files
							</button>
						</span>
					</>
				)}
				<input
					ref={input}
					type="file"
					multiple
					className="hidden"
					onChange={(e) => {
						take(e.target.files);
						e.target.value = "";
					}}
				/>
			</div>
			<Where
				roots={roots}
				root={root}
				setRoot={setRoot}
				folder={folder}
				setFolder={setFolder}
			/>
			<p className="text-[13px] text-text-secondary">
				A copy goes into that media folder, then Import runs on it. The files
				you dropped are not moved.
			</p>
			<Problem error={send.error} />
			{placed.length > 0 && (
				<div className="text-[13px] space-y-0.5" role="status">
					<p className="text-text-secondary">
						{note ? "Copied in:" : "Copied in, and importing now:"}
					</p>
					{placed.map((p) => (
						<p key={`${p.root}/${p.path}`} className="text-text-primary">
							{p.root} / {p.path}
							{p.renamed && (
								<span className="text-warning">
									{" "}
									(renamed: that name was taken)
								</span>
							)}
						</p>
					))}
				</div>
			)}
			{note && <p className="text-[13px] text-warning">{note}</p>}
		</div>
	);
}

function FromAddress({
	projectId,
	roots,
}: {
	projectId: string;
	roots: Root[];
}) {
	const qc = useQueryClient();
	const [root, setRoot] = useState(roots[0].name);
	const [folder, setFolder] = useState("");
	const [url, setUrl] = useState("");
	const get = useMutation({
		mutationFn: () =>
			media.download(projectId, url.trim(), root, folder.trim()),
		onSuccess: () => {
			setUrl("");
			qc.invalidateQueries({ queryKey: jobsKey(projectId) });
		},
	});
	return (
		<details className="group border-t border-border pt-3">
			<summary className="cursor-pointer text-sm font-semibold text-accent hover:text-accent-hover list-none flex items-center gap-1.5">
				<FoldMark />
				Or download one from an address
			</summary>
			<form
				className="space-y-3 mt-3"
				onSubmit={(e) => {
					e.preventDefault();
					if (url.trim() && !get.isPending) get.mutate();
				}}
			>
				<TextField
					label="Address of the file"
					value={url}
					onChange={(v) => {
						setUrl(v);
						get.reset();
					}}
					placeholder="https://example.org/archive/photo.jpg"
					hint="A picture, video or sound file. The address and today's date are kept with it as where it came from."
					mono
				/>
				<Where
					roots={roots}
					root={root}
					setRoot={setRoot}
					folder={folder}
					setFolder={setFolder}
				/>
				<Button
					type="submit"
					variant="secondary"
					disabled={!url.trim() || get.isPending}
					why="Paste the file's address first."
				>
					{get.isPending ? "Starting…" : "Download"}
				</Button>
				<Problem error={get.error} />
				{get.isSuccess && (
					<p role="status" className="text-[13px] text-text-secondary">
						Downloading; Import shows how it goes.
					</p>
				)}
			</form>
		</details>
	);
}
