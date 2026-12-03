// The project's media folders (roots): where its files are on this machine.
// A root inside the project folder travels with it; one outside it is
// placed per machine, and a copy of the project on another machine is told
// where it is there ("locate"). Files stay where they are: the tracker
// records them, and Scan folders looks inside every folder listed. With none
// yet, the first is added in the Scan folders panel above (AddFolder).

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { machine, media, type ProjectSummary, type Root } from "../api.ts";
import { useMachine } from "../Person.tsx";
import { whenShort } from "../recent-words.ts";
import { Button, Problem, Status, TextField } from "../ui.tsx";
import { nameFor } from "./folder-name.ts";

const FIELD =
	"h-10 bg-card-bg border border-border-strong rounded-lg px-3 text-sm text-text-primary min-w-0";

function useRootsAnswer(projectId: string) {
	const qc = useQueryClient();
	return () =>
		qc.invalidateQueries({ queryKey: ["catalog", projectId, "summary"] });
}

export function MediaFolders({
	projectId,
	roots,
	byRoot,
}: {
	projectId: string;
	roots: Root[];
	byRoot: ProjectSummary["counts"]["byRoot"];
}) {
	return (
		<section
			aria-labelledby="folders"
			className="bg-card-bg border border-border rounded-xl p-6 space-y-5"
		>
			<div className="space-y-1.5">
				<h2 id="folders" className="text-lg text-text-primary">
					Media folders
				</h2>
				<p className="text-sm text-text-secondary">
					The folders where this project's files live. Files stay where they
					are: the tracker only records them, and Scan folders looks inside
					every folder listed here.
				</p>
			</div>
			{roots.length > 0 && (
				<AddFolder projectId={projectId} taken={roots.map((r) => r.name)} />
			)}
			{roots.length === 0 ? (
				<p className="text-sm text-text-secondary">
					None yet: add the first one above.
				</p>
			) : (
				<ul className="border border-border rounded-lg divide-y divide-border">
					{roots.map((r) => (
						<FolderRow
							key={r.id}
							projectId={projectId}
							root={r}
							files={byRoot[r.name]}
						/>
					))}
				</ul>
			)}
		</section>
	);
}

function FolderIcon() {
	return (
		<svg
			width="20"
			height="20"
			viewBox="0 0 18 18"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			aria-hidden="true"
			className="text-text-primary/75 shrink-0 mt-0.5"
		>
			<path d="M2 5.5a1.5 1.5 0 0 1 1.5-1.5H7l1.5 2h6A1.5 1.5 0 0 1 16 7.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 2 13.5z" />
		</svg>
	);
}

function FolderRow({
	projectId,
	root,
	files,
}: {
	projectId: string;
	root: Root;
	files?: { files: number; lastSeenAt: string | null };
}) {
	const done = useRootsAnswer(projectId);
	const [editing, setEditing] = useState(false);
	const [name, setName] = useState(root.name);
	const [note, setNote] = useState(root.note);
	const [folder, setFolder] = useState("");
	const edit = useMutation({
		mutationFn: () => {
			const fields: { name?: string; note?: string } = {};
			if (name.trim() !== root.name) fields.name = name.trim();
			if (note !== root.note) fields.note = note;
			return media.editRoot(projectId, root.name, fields);
		},
		onSuccess: () => {
			done();
			setEditing(false);
		},
	});
	const locate = useMutation({
		mutationFn: () => media.locateRoot(projectId, root.name, folder.trim()),
		onSuccess: () => {
			done();
			setFolder("");
		},
	});
	const ok = root.status === "ok";
	const n = files?.files ?? 0;
	return (
		<li className="px-4 py-3.5 space-y-3">
			<div className="flex flex-wrap items-start gap-x-4 gap-y-1.5">
				<FolderIcon />
				<span className="flex-1 basis-64 min-w-0 flex flex-col gap-0.5">
					<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<span className="text-sm font-semibold text-text-primary">
							{root.name}
						</span>
						{root.inProject && (
							<span className="text-xs text-text-secondary">
								inside the project folder
							</span>
						)}
						{!ok && <Status ok={false}>{root.status}</Status>}
					</span>
					<span
						className="font-mono text-[13px] text-text-primary wrap-anywhere"
						title={root.folder ?? ""}
					>
						{root.folder ?? "Not placed on this machine"}
					</span>
					{root.note && !editing && (
						<span className="text-[13px] text-text-secondary">{root.note}</span>
					)}
					{root.warnings.map((w) => (
						<span key={w} className="text-[13px] text-warning">
							{w}
						</span>
					))}
					<span className="text-[13px] text-text-primary/80">
						{n} {n === 1 ? "file" : "files"}
						<span className="text-text-secondary">
							{" · "}
							{files?.lastSeenAt
								? `last found ${whenShort(files.lastSeenAt)}`
								: "not looked in yet"}
						</span>
					</span>
				</span>
				{!editing && (
					<button
						type="button"
						className="link text-[13px] font-semibold"
						onClick={() => setEditing(true)}
						aria-label={`Rename ${root.name} or change its note`}
					>
						Rename or note
					</button>
				)}
			</div>
			{editing && (
				<form
					className="grid md:grid-cols-2 gap-3 pl-9"
					onSubmit={(e) => {
						e.preventDefault();
						if (name.trim()) edit.mutate();
					}}
				>
					<TextField
						label="Name"
						value={name}
						onChange={setName}
						hint="How the project refers to it, on every machine. Renaming keeps every file and its history; the folder on disk is not renamed."
					/>
					<TextField label="Note" value={note} onChange={setNote} />
					<div className="flex gap-2">
						<Button
							type="submit"
							disabled={edit.isPending || !name.trim()}
							why="A media folder needs a name."
						>
							Save
						</Button>
						<Button
							quiet
							onClick={() => {
								setEditing(false);
								setName(root.name);
								setNote(root.note);
								edit.reset();
							}}
						>
							Cancel
						</Button>
					</div>
				</form>
			)}
			<Problem error={edit.error} />
			{!ok && (
				<form
					className="flex flex-wrap items-end gap-2 pl-9"
					onSubmit={(e) => {
						e.preventDefault();
						if (folder.trim()) locate.mutate();
					}}
				>
					<div className="flex-1 min-w-64">
						<TextField
							label="Where is this folder on this machine?"
							value={folder}
							onChange={setFolder}
							placeholder="E:\Footage\Interviews"
							mono
						/>
					</div>
					<Button type="submit" disabled={!folder.trim() || locate.isPending}>
						Locate
					</Button>
				</form>
			)}
			<Problem error={locate.error} />
		</li>
	);
}

/**
 * One line: choose the folder (where this machine can open a folder
 * dialog) or paste its path, then Add. It is named after itself unless the
 * person names it.
 */
export function AddFolder({
	projectId,
	taken,
}: {
	projectId: string;
	taken: string[];
}) {
	const done = useRootsAnswer(projectId);
	const dialog = useMachine().data?.folderDialog ?? false;
	const [folder, setFolder] = useState("");
	const [more, setMore] = useState(false);
	const [name, setName] = useState("");
	const [note, setNote] = useState("");
	const named = name.trim() || nameFor(folder, taken);
	const add = useMutation({
		mutationFn: () => media.addRoot(projectId, named, folder.trim(), note),
		onSuccess: () => {
			done();
			setFolder("");
			setName("");
			setNote("");
			setMore(false);
		},
	});
	const choose = useMutation({
		mutationFn: machine.chooseFolder,
		onSuccess: (r) => {
			if (r.folder) {
				setFolder(r.folder);
				add.reset();
			}
		},
	});
	return (
		<form
			className="space-y-2"
			onSubmit={(e) => {
				e.preventDefault();
				if (folder.trim() && !add.isPending) add.mutate();
			}}
		>
			<label
				htmlFor="new-folder"
				className="block text-sm font-semibold text-text-primary"
			>
				Add a folder
			</label>
			<div className="flex flex-wrap gap-2">
				{dialog && (
					<Button onClick={() => choose.mutate()} disabled={choose.isPending}>
						{choose.isPending ? "Choosing…" : "Choose folder…"}
					</Button>
				)}
				<input
					id="new-folder"
					value={folder}
					onChange={(e) => {
						setFolder(e.target.value);
						add.reset();
					}}
					placeholder={dialog ? "or paste a path" : "Paste the folder's path"}
					className={`${FIELD} flex-1 basis-64 font-mono text-[13px]`}
				/>
				<Button
					type="submit"
					variant="secondary"
					disabled={!folder.trim() || add.isPending}
					why={
						dialog
							? "Choose a folder, or paste its path, first."
							: "Paste the folder's path first."
					}
				>
					{add.isPending ? "Adding…" : "Add"}
				</Button>
			</div>
			{folder.trim() && !more && (
				<p className="text-[13px] text-text-secondary">
					It will be called{" "}
					<strong className="text-text-primary">{named}</strong> in this
					project.
				</p>
			)}
			{more ? (
				<div className="grid md:grid-cols-2 gap-3 pt-1">
					<TextField
						label="Name"
						value={name}
						onChange={setName}
						placeholder={nameFor(folder, taken)}
						hint="How the project refers to it, on every machine."
					/>
					<TextField
						label="Note"
						value={note}
						onChange={setNote}
						placeholder="Camera B cards, day 2"
					/>
				</div>
			) : (
				<button
					type="button"
					className="link text-sm font-semibold"
					onClick={() => setMore(true)}
				>
					Name it or add a note (optional)
				</button>
			)}
			<Problem error={choose.error ?? add.error} />
		</form>
	);
}
