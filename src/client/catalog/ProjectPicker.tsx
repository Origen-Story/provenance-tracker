// The projects this machine knows, and opening or making one. A project is a
// folder: its catalog is inside it, so opening one is naming its folder,
// picked in the system's folder dialog (D90) or pasted.

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import {
	ApiError,
	machine,
	projects,
	type KnownProject,
	type ProjectStatus,
} from "./api.ts";
import { PERSON_POPOVER, useMachine } from "./Person.tsx";
import WebCredentialsForm from "./WebCredentials.tsx";
import OriginMix from "../components/origin/OriginMix.tsx";
import {
	Button,
	Card,
	CardLink,
	Chevron,
	InfoPanel,
	Loading,
	PageTitle,
	Problem,
	Status,
} from "./ui.tsx";

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

export default function ProjectPicker() {
	const { data, isLoading, error } = useQuery({
		queryKey: ["catalog", "projects"],
		queryFn: projects.list,
	});
	const you = useMachine().data;
	return (
		<>
			<PageTitle
				title="Projects"
				description="Each project is a folder on this machine that records where its media came from. The folder can be copied, archived or moved whole."
			/>
			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
				<div className="space-y-8 min-w-0">
					<section aria-labelledby="on-this-machine">
						<h2 id="on-this-machine" className="text-lg text-text-primary mb-3">
							On this machine
						</h2>
						{isLoading && <Loading />}
						<Problem error={error} />
						{data && data.projects.length === 0 && (
							<InfoPanel>
								<p className="text-sm text-text-secondary">
									No projects on this machine yet. Open a project folder, or
									make one, below.
								</p>
							</InfoPanel>
						)}
						{data && data.projects.length > 0 && (
							<ul className="space-y-3">
								{data.projects.map((p) => (
									<li key={p.projectId}>
										<ProjectRow project={p} />
									</li>
								))}
							</ul>
						)}
					</section>
					<AddProject />
				</div>
				<aside className="space-y-4">
					<WebCredentialsForm />
					<InfoPanel className="flex gap-3 items-start">
						<PersonIcon />
						<p className="text-sm text-text-secondary">
							{you?.person ? (
								<>
									Edits on this machine are recorded as{" "}
									<strong className="text-text-primary">{you.person}</strong>.
									Your name is in the header, top right; press it to change it.
								</>
							) : (
								<>
									Edits on this machine are recorded under your name, and are
									refused until it is set.{" "}
									<button
										type="button"
										popoverTarget={PERSON_POPOVER}
										className="text-accent underline underline-offset-3 hover:text-accent-hover cursor-pointer"
									>
										Set your name
									</button>
								</>
							)}
						</p>
					</InfoPanel>
				</aside>
			</div>
		</>
	);
}

function PersonIcon() {
	return (
		<svg
			width="20"
			height="20"
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			aria-hidden="true"
			className="text-text-secondary shrink-0 mt-px"
		>
			<circle cx="10" cy="7" r="3.5" />
			<path d="M3.5 17c1.2-3 3.6-4.5 6.5-4.5s5.3 1.5 6.5 4.5" />
		</svg>
	);
}

const STATUS_WORDS: Record<Exclude<ProjectStatus, "ok">, string> = {
	"folder missing": "Folder missing",
	"no catalog": "No catalog in the folder",
	"not readable": "Cannot be read",
	"another project": "Another project is there now",
};

function ProjectRow({ project }: { project: KnownProject }) {
	if (project.status === "ok") {
		const c = project.counts;
		return (
			<CardLink
				to={`/catalog/${project.projectId}`}
				className="flex items-center gap-5 px-5 py-4"
			>
				<span className="min-w-0 flex-1">
					<span className="block font-display text-lg font-bold tracking-[-0.02em]">
						{project.name ?? "(no name read)"}
					</span>
					<span
						className="block font-mono text-[13px] text-text-secondary truncate mt-0.5"
						title={project.folder}
					>
						{project.folder}
					</span>
				</span>
				{c && (
					<span className="hidden sm:flex flex-col items-end gap-2 w-56 shrink-0">
						<OriginMix byOrigin={c.byOrigin} className="w-full" />
						<span className="text-[13px] text-text-secondary">
							{plural(c.sources, "source")} ·{" "}
							{plural(c.outputs, "finished edit")}
						</span>
					</span>
				)}
				<Chevron />
			</CardLink>
		);
	}
	return <UnavailableRow project={project} />;
}

// A project this machine cannot open: say why, and let it be forgotten here.
// One that opens is forgotten from its own settings page.
function UnavailableRow({ project }: { project: KnownProject }) {
	const qc = useQueryClient();
	const forget = useMutation({
		mutationFn: () => projects.forget(project.projectId),
		onSuccess: (r) =>
			qc.setQueryData(["catalog", "projects"], { projects: r.projects }),
	});
	return (
		<Card className="flex items-center gap-5">
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-center gap-2">
					<span className="font-display text-lg font-bold tracking-[-0.02em] text-text-primary">
						{project.name ?? "(no name read)"}
					</span>
					<Status ok={false}>
						{STATUS_WORDS[project.status as Exclude<ProjectStatus, "ok">] ??
							project.status}
					</Status>
				</div>
				<p
					className="font-mono text-[13px] text-text-secondary truncate mt-0.5"
					title={project.folder}
				>
					{project.folder}
				</p>
				{project.detail && (
					<p className="text-[13px] text-warning mt-1">{project.detail}</p>
				)}
				<Problem error={forget.error} />
			</div>
			<Button
				size="sm"
				disabled={forget.isPending}
				onClick={() => {
					if (
						confirm(
							`Forget ${project.folder} on this machine? Nothing there is deleted or changed; opening the folder again brings the project back.`,
						)
					)
						forget.mutate();
				}}
			>
				Forget it here
			</Button>
		</Card>
	);
}

type Mode = "open" | "new";

const MODE_HELP: Record<Mode, string> = {
	open: "Pick a folder that already holds a project, for example one copied from another machine.",
	new: "Pick an empty folder, or name a new one: it is made if it does not exist yet. The project's records are kept in it; your media stays where it is.",
};

// Opening and making share one form: a choice between them, the folder, and
// a name when making. Each refusal shows under the button that caused it.
function AddProject() {
	const qc = useQueryClient();
	const navigate = useNavigate();
	const dialog = useMachine().data?.folderDialog ?? false;
	const [mode, setMode] = useState<Mode>("open");
	const [folder, setFolder] = useState("");
	const [name, setName] = useState("");
	const done = (r: { projectId: string }) => {
		qc.invalidateQueries({ queryKey: ["catalog", "projects"] });
		navigate(`/catalog/${r.projectId}`);
	};
	const open = useMutation({
		mutationFn: (takeOver: boolean) => projects.open(folder.trim(), takeOver),
		onSuccess: done,
	});
	const create = useMutation({
		mutationFn: () => projects.create(folder.trim(), name.trim()),
		onSuccess: done,
	});
	const choose = useMutation({
		mutationFn: machine.chooseFolder,
		onSuccess: (r) => {
			if (r.folder) {
				setFolder(r.folder);
				open.reset();
				create.reset();
			}
		},
	});
	const busy = open.isPending || create.isPending;
	const missing = !folder.trim()
		? "Choose a project folder first."
		: mode === "new" && !name.trim()
			? "Give the project a name first."
			: "";
	// The folder holds a project this machine already has somewhere else.
	const elsewhere =
		open.error instanceof ApiError
			? ((open.error.data as { elsewhere?: { folder: string } } | null)
					?.elsewhere ?? null)
			: null;
	const submit = (e: FormEvent) => {
		e.preventDefault();
		if (missing || busy) return;
		if (mode === "open") open.mutate(false);
		else create.mutate();
	};
	const pick = (m: Mode) => {
		setMode(m);
		open.reset();
		create.reset();
	};
	const label =
		mode === "open"
			? open.isPending
				? "Opening…"
				: "Open project"
			: create.isPending
				? "Making…"
				: "Make project";
	return (
		<section aria-labelledby="add-project">
			<Card className="p-6">
				<h2 id="add-project" className="text-lg text-text-primary mb-4">
					Add a project
				</h2>
				<div
					role="group"
					aria-label="Open or make a project"
					className="flex gap-1 p-1 bg-info-bg rounded-[10px] mb-3"
				>
					{(["open", "new"] as const).map((m) => (
						<button
							key={m}
							type="button"
							aria-pressed={mode === m}
							onClick={() => pick(m)}
							className={`flex-1 h-10 rounded-[7px] text-sm font-semibold cursor-pointer ${mode === m ? "bg-card-bg text-text-primary shadow-[0_1px_3px_rgba(20,22,27,0.18)]" : "text-text-secondary hover:text-text-primary"}`}
						>
							{m === "open" ? "Open an existing project" : "Make a new project"}
						</button>
					))}
				</div>
				<p className="text-sm text-text-secondary mb-5">{MODE_HELP[mode]}</p>
				<form onSubmit={submit} className="space-y-4">
					<div>
						<label
							htmlFor="project-folder"
							className="block text-sm font-semibold text-text-primary mb-1.5"
						>
							Project folder
						</label>
						<div className="flex flex-wrap gap-2">
							{dialog && (
								<Button
									onClick={() => choose.mutate()}
									disabled={choose.isPending}
								>
									<FolderIcon />
									{choose.isPending ? "Choosing…" : "Choose folder…"}
								</Button>
							)}
							<input
								id="project-folder"
								value={folder}
								onChange={(e) => {
									setFolder(e.target.value);
									open.reset();
									create.reset();
								}}
								placeholder={
									dialog
										? "or paste a path, like D:\\Films\\MyProject"
										: "Paste a path, like D:\\Films\\MyProject"
								}
								className="flex-1 min-w-60 h-10 bg-card-bg border border-border-strong rounded-lg px-3 font-mono text-[13px] text-text-primary"
							/>
						</div>
						{choose.isPending && (
							<p className="text-[13px] text-text-secondary mt-1.5">
								The folder dialog is open on this machine. It may be behind this
								window.
							</p>
						)}
						<Problem error={choose.error} />
					</div>
					{mode === "new" && (
						<div>
							<label
								htmlFor="project-name"
								className="block text-sm font-semibold text-text-primary mb-1.5"
							>
								Project name
							</label>
							<input
								id="project-name"
								value={name}
								onChange={(e) => {
									setName(e.target.value);
									create.reset();
								}}
								placeholder="Shown in the header and on exports"
								className="w-full h-10 bg-card-bg border border-border-strong rounded-lg px-3 text-sm text-text-primary"
							/>
						</div>
					)}
					<Button
						type="submit"
						disabled={!!missing || busy}
						why={missing || undefined}
					>
						{label}
					</Button>
					<Problem error={mode === "open" ? open.error : create.error} />
					{mode === "open" && elsewhere && (
						<div className="space-y-2 text-sm text-text-secondary">
							<p>
								If this folder is a copy to look at, leave it. If it is where
								the project lives now, open it here: this machine's signing
								certificate, identity and media folders for the project then
								follow it, and the folder at{" "}
								<span className="font-mono text-[13px] text-text-primary break-all">
									{elsewhere.folder}
								</span>{" "}
								is no longer the one this machine opens.
							</p>
							<Button
								variant="quiet"
								disabled={open.isPending}
								onClick={() => open.mutate(true)}
							>
								This is where the project lives now: open it here
							</Button>
						</div>
					)}
				</form>
			</Card>
		</section>
	);
}

function FolderIcon() {
	return (
		<svg
			width="18"
			height="18"
			viewBox="0 0 18 18"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			aria-hidden="true"
		>
			<path d="M2 5.5a1.5 1.5 0 0 1 1.5-1.5H7l1.5 2h6A1.5 1.5 0 0 1 16 7.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 2 13.5z" />
		</svg>
	);
}
