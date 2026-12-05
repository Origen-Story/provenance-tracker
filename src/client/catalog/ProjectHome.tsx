// A project at a glance: what it holds and what needs doing, how much
// generative AI is in its media (the origin spectrum, every position shown),
// the same by kind, and what happened lately.

import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { projects, type ProjectSummary } from "./api.ts";
import { KIND_LABEL } from "./labels.ts";
import { ScanIcon } from "./media/Jobs.tsx";
import { newestSignedName, whenShort, workLine } from "./recent-words.ts";
import OriginMix from "../components/origin/OriginMix.tsx";
import { POSITIONS, dotStyle } from "../components/origin/originClasses.js";
import {
	buttonClass,
	Card,
	CardLink,
	Chevron,
	InfoPanel,
	Loading,
	Problem,
} from "./ui.tsx";

type Position = { id: string; label: string };

const LABEL =
	"text-xs font-semibold uppercase tracking-[0.06em] text-text-secondary";
const COUNT =
	"font-display font-extrabold text-[2.5rem] leading-none tracking-[-0.03em]";

export default function ProjectHome() {
	const { projectId } = useParams();
	const { data, isLoading, error } = useQuery({
		queryKey: ["catalog", projectId, "summary"],
		queryFn: () => projects.summary(projectId!),
	});
	if (isLoading) return <Loading />;
	if (error || !data)
		return <Problem error={error ?? "This project could not be read"} />;
	const unknown = data.counts.needSourceType;
	const notConfirmed = data.counts.notConfirmed;
	const rootsAway = data.roots.filter((r) => r.status !== "ok");
	return (
		<div className="space-y-8">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="min-w-0">
					<h1 className="text-[2.25rem] leading-tight text-text-primary">
						{data.name}
					</h1>
					{data.settings.description && (
						<p className="text-[15px] text-text-secondary mt-1.5">
							{data.settings.description}
						</p>
					)}
					<p
						className="font-mono text-[13px] text-text-secondary mt-1 truncate"
						title={data.folder}
					>
						{data.folder}
					</p>
				</div>
				<Link to="media" className={buttonClass("primary")}>
					<ScanIcon />
					Scan for new files
				</Link>
			</div>

			{rootsAway.length > 0 && (
				<p
					role="status"
					className="text-sm text-warning bg-warning/10 border border-warning/30 rounded-lg px-4 py-3"
				>
					{rootsAway.length === 1
						? `The media folder ${rootsAway[0].name} is ${rootsAway[0].status} on this machine.`
						: `${rootsAway.length} media folders are not where this machine expects them.`}{" "}
					<Link to="media" className="link">
						See the media folders
					</Link>
				</p>
			)}

			<section
				aria-label="What this project holds"
				className="grid grid-cols-2 lg:grid-cols-4 gap-4"
			>
				<CountCard
					to="assets"
					label="Assets"
					value={data.counts.sources}
					action="See all assets"
				/>
				<CountCard
					to="assets?class=unknown"
					label="Need a source type"
					value={unknown}
					action={unknown ? "Say how they were made" : "None waiting"}
					attention={unknown > 0}
				/>
				<CountCard
					to="outputs"
					label="Finished edits"
					value={data.counts.outputs}
					action="Open finished edits"
				/>
				<InfoPanel className="flex flex-col gap-3">
					<span className={LABEL}>Signed copies</span>
					<span className={`${COUNT} text-text-primary`}>
						{data.signed.count}
					</span>
					<span className="text-sm text-text-secondary break-words">
						{data.signed.newest ? (
							<>
								Newest:{" "}
								<Link
									to={`outputs/${data.signed.newest.assetId}`}
									className="link"
									title={data.signed.newest.title}
								>
									{newestSignedName(data.signed.newest)}
								</Link>
							</>
						) : (
							"None signed yet"
						)}
					</span>
				</InfoPanel>
			</section>

			{notConfirmed > 0 && (
				<p className="-mt-4 text-sm text-text-secondary">
					{notConfirmed} {notConfirmed === 1 ? "file has" : "files have"} a
					source type that is not confirmed yet.{" "}
					<Link to="assets?unconfirmed=1" className="link font-semibold">
						Confirm {notConfirmed === 1 ? "it" : "them"}
					</Link>
				</p>
			)}

			<Spectrum data={data} />

			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
				<ByKind data={data} />
				<RecentWork data={data} />
			</div>
		</div>
	);
}

function CountCard({
	to,
	label,
	value,
	action,
	attention,
}: {
	to: string;
	label: string;
	value: number;
	action: string;
	attention?: boolean;
}) {
	return (
		<CardLink
			to={to}
			tone={attention ? "attention" : undefined}
			className="flex flex-col gap-3 p-5"
		>
			<span className={LABEL}>{label}</span>
			<span className="flex items-center justify-between">
				<span className={COUNT}>{value}</span>
				<Chevron />
			</span>
			<span className="text-sm text-accent">{action}</span>
		</CardLink>
	);
}

function Spectrum({ data }: { data: ProjectSummary }) {
	const by = data.counts.byOrigin;
	const total = data.counts.sources;
	const positions = POSITIONS as Position[];
	return (
		<Card className="p-6 space-y-5">
			<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
				<h2 id="spectrum" className="text-lg text-text-primary">
					Origin spectrum
				</h2>
				<span className="text-sm text-text-secondary">
					How much generative AI is in this project's media.
				</span>
			</div>
			<OriginMix byOrigin={by} className="h-4" />
			<ul
				aria-labelledby="spectrum"
				className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3"
			>
				{positions.map((p) => {
					const n = by[p.id] ?? 0;
					return (
						<li key={p.id}>
							<CardLink
								to={`assets?position=${p.id}`}
								className="flex flex-col justify-between gap-3 p-4 h-full"
							>
								<span className="flex items-center gap-2 text-[13px] font-semibold leading-tight">
									<span
										className="size-2.5 rounded-full shrink-0"
										style={dotStyle(p.id)}
										aria-hidden="true"
									/>
									{p.label}
								</span>
								<span className="flex items-baseline gap-2">
									<span className="font-display font-extrabold text-[1.75rem] leading-none tracking-[-0.03em]">
										{n}
									</span>
									<span className="text-[13px] text-text-secondary">
										{n === 0 || !total
											? "none"
											: `${Math.round((n / total) * 100)}%`}
									</span>
								</span>
							</CardLink>
						</li>
					);
				})}
			</ul>
		</Card>
	);
}

function ByKind({ data }: { data: ProjectSummary }) {
	const kinds = Object.entries(data.counts.byKindOrigin);
	return (
		<Card className="p-6">
			<h2 className="text-lg text-text-primary mb-3">By kind</h2>
			{kinds.length === 0 && (
				<p className="text-sm text-text-secondary">
					No sources yet. Add a media folder and scan it on the Media page.
				</p>
			)}
			<ul className="divide-y divide-border">
				{kinds.map(([kind, byOrigin]) => {
					const n = Object.values(byOrigin).reduce((a, b) => a + b, 0);
					const unknown = byOrigin.unknown ?? 0;
					return (
						<li key={kind}>
							<Link
								to={`assets?kind=${kind}`}
								className="grid grid-cols-[minmax(0,1fr)_3rem_minmax(6rem,10rem)_7rem] items-center gap-4 py-3 no-underline text-text-primary hover:text-text-primary group"
							>
								<span className="text-sm font-semibold text-accent underline underline-offset-3 group-hover:text-accent-hover truncate">
									{KIND_LABEL[kind] ?? kind}
								</span>
								<span className="text-sm font-semibold text-right tabular-nums">
									{n}
								</span>
								<OriginMix byOrigin={byOrigin} />
								<span className="text-[13px] text-text-secondary text-right">
									{unknown ? `${unknown} unknown` : "all placed"}
								</span>
							</Link>
						</li>
					);
				})}
			</ul>
		</Card>
	);
}

function RecentWork({ data }: { data: ProjectSummary }) {
	return (
		<InfoPanel className="p-6">
			<h2 className="text-lg text-text-primary mb-3">Recent work</h2>
			{data.recent.length === 0 ? (
				<p className="text-sm text-text-secondary">Nothing yet.</p>
			) : (
				<ol className="space-y-3">
					{data.recent.map((item, i) => {
						const line = workLine(item);
						return (
							<li key={i} className="text-sm">
								<span
									className={`block font-semibold ${line.failed ? "text-warning" : "text-text-primary"}`}
								>
									{line.title}
								</span>
								<span className="block text-[13px] text-text-secondary">
									{[line.detail, whenShort(item.at)]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</li>
						);
					})}
				</ol>
			)}
		</InfoPanel>
	);
}
