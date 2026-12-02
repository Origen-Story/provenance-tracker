// The app's frame: the mark, the project and its pages, and on the right who
// is working on this machine (pressed, it opens the name form) and the
// project's settings.

import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useParams } from "react-router";
import { projects } from "./api.ts";
import { WorkingNote } from "./media/Jobs.tsx";
import PersonForm, { PERSON_POPOVER, useMachine } from "./Person.tsx";
import Logo from "./Logo.tsx";

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	const letters =
		parts.length > 1
			? parts[0][0] + parts[parts.length - 1][0]
			: (parts[0] ?? "").slice(0, 2);
	return letters.toUpperCase();
}

function Gear() {
	return (
		<svg
			width="22"
			height="22"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.7"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="3" />
			<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
		</svg>
	);
}

export default function CatalogShell() {
	const { projectId } = useParams();
	const { data: summary } = useQuery({
		queryKey: ["catalog", projectId, "summary"],
		queryFn: () => projects.summary(projectId!),
		enabled: !!projectId,
	});
	const machineView = useMachine().data;
	const person = machineView?.person ?? "";
	const tab = ({ isActive }: { isActive: boolean }) =>
		`flex items-center no-underline text-[15px] ${isActive ? "text-white font-semibold shadow-[inset_0_-3px_0_#8fa6ff]" : "text-[#c3c8d1] font-medium hover:text-white"}`;
	const base = `/catalog/${projectId}`;
	return (
		<div className="min-h-screen bg-app-bg">
			<header className="bg-header text-white min-h-[72px] px-8 flex flex-wrap items-center gap-x-7 gap-y-2">
				<Link
					to="/catalog"
					className="no-underline py-3"
					aria-label="Provenance Tracker, all projects"
				>
					<Logo />
				</Link>
				{projectId && (
					<>
						<span className="w-px h-7 bg-[#3a3f49]" aria-hidden="true" />
						<Link
							to="/catalog"
							title="Switch project"
							className="no-underline flex items-center gap-2 h-10 px-3 rounded-lg bg-[#23262e] border border-[#3a3f49] text-white hover:text-white hover:border-[#8fa6ff] text-sm font-semibold"
						>
							{summary?.name ?? "…"}
							<svg
								width="14"
								height="14"
								viewBox="0 0 14 14"
								fill="none"
								stroke="#aeb4be"
								strokeWidth="1.8"
								aria-hidden="true"
							>
								<path d="M3 5l4 4 4-4" />
							</svg>
						</Link>
						<nav aria-label="Project" className="flex gap-6 self-stretch">
							<NavLink to={base} end className={tab}>
								Home
							</NavLink>
							<NavLink to={`${base}/assets`} className={tab}>
								Assets
							</NavLink>
							<NavLink to={`${base}/media`} className={tab}>
								Media
							</NavLink>
							<NavLink to={`${base}/outputs`} className={tab}>
								Finished edits
							</NavLink>
						</nav>
						<WorkingNote projectId={projectId} />
					</>
				)}
				<span className="grow" />
				<div className="flex items-center gap-4 py-3">
					{machineView && !person && (
						<button
							type="button"
							popoverTarget={PERSON_POPOVER}
							className="h-10 px-3 rounded-lg text-sm font-semibold text-[#ffd27a] bg-[#3a2c0a] border border-[#7a5a12] hover:border-[#ffd27a] cursor-pointer"
						>
							Set your name
						</button>
					)}
					{person && (
						<button
							type="button"
							popoverTarget={PERSON_POPOVER}
							className="flex items-center gap-2.5 text-left text-white cursor-pointer rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#23262e]"
							title="Your name on this machine: edits are recorded under it."
						>
							<span
								className="size-[34px] rounded-full bg-[#8fa6ff] text-[#14161b] flex items-center justify-center text-[13px] font-bold"
								aria-hidden="true"
							>
								{initials(person)}
							</span>
							<span className="flex flex-col gap-[3px]">
								<span className="text-sm font-semibold leading-none">
									{person}
								</span>
								<span className="text-[11px] leading-none text-[#aeb4be]">
									records edits as you
								</span>
							</span>
						</button>
					)}
					{projectId && (
						<NavLink
							to={`${base}/settings`}
							aria-label="Project settings"
							title="Project settings"
							className={({ isActive }) =>
								`size-11 rounded-lg flex items-center justify-center no-underline ${isActive ? "text-white bg-[#23262e]" : "text-[#c3c8d1] hover:text-white"}`
							}
						>
							<Gear />
						</NavLink>
					)}
				</div>
			</header>
			{/* Your name, opened from the header or any page (popoverTarget). */}
			<div
				id={PERSON_POPOVER}
				popover="auto"
				className="inset-auto top-20 right-8 m-0 w-[min(440px,calc(100vw-2rem))] p-0 bg-transparent backdrop:bg-black/10"
			>
				<PersonForm />
			</div>
			<main className="mx-auto max-w-[1240px] px-8 pt-10 pb-20">
				<Outlet />
			</main>
		</div>
	);
}
