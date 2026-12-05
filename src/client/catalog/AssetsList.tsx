// The project's sources: the media its edits are made from. Finished edits
// have their own page. Filters live in the address, so Back and a bookmark
// keep them. Kind and source type are changed in the row, or on many rows at
// once, and saved at once, each change in the asset's history.

import { useEffect, useState, type ReactNode } from "react";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { POSITIONS } from "@provenancetracker/core/origin-vocabulary.js";
import { OriginBadge } from "./badge.tsx";
import {
	assets,
	fileUrl,
	projects,
	type AssetFilter,
	type AssetSummary,
} from "./api.ts";
import {
	bulkDone,
	SHOW_OPTIONS,
	showOf,
	withShow,
	type Show,
} from "./assets-show.ts";
import { CLASS_OPTIONS, KIND_LABEL, KINDS, mediaKind } from "./labels.ts";
import { dotStyle } from "../components/origin/originClasses.js";
import { buttonClass, Button, Loading, PageTitle, Problem } from "./ui.tsx";

const PAGE = 100;

type View = "list" | "large" | "grid";
type Position = { id: string; label: string };

const SELECT =
	"h-9 bg-card-bg border border-border-strong rounded-lg px-2 text-[13px] text-text-primary max-w-full";

export default function AssetsList() {
	const { projectId } = useParams();
	const qc = useQueryClient();
	const [params, setParams] = useSearchParams();
	const view: View =
		params.get("view") === "large" || params.get("view") === "grid"
			? (params.get("view") as View)
			: "list";
	const show = showOf(params);
	const filter: AssetFilter = {
		sources: true,
		kind: params.get("kind") ?? undefined,
		class: params.get("class") ?? undefined,
		position: params.get("position") ?? undefined,
		unconfirmed: show === "unconfirmed",
		q: params.get("q") ?? undefined,
		removed: params.get("removed") === "1",
		limit: PAGE,
		offset: Number(params.get("offset") ?? 0) || 0,
	};
	const change = (edit: (next: URLSearchParams) => void, replace = false) => {
		const next = new URLSearchParams(params);
		edit(next);
		next.delete("offset");
		setParams(next, { replace });
	};
	const set = (key: string, value: string | null) =>
		change((n) => (value ? n.set(key, value) : n.delete(key)), key === "q");

	// The search box waits for a pause in typing before it asks.
	const [words, setWords] = useState(filter.q ?? "");
	useEffect(() => {
		const t = setTimeout(() => {
			if (words.trim() !== (params.get("q") ?? ""))
				set("q", words.trim() || null);
		}, 300);
		return () => clearTimeout(t);
	}, [words]);

	const { data, isLoading, error, isFetching } = useQuery({
		queryKey: ["catalog", projectId, "assets", filter],
		queryFn: () => assets.list(projectId!, filter),
		placeholderData: keepPreviousData,
	});
	const summary = useQuery({
		queryKey: ["catalog", projectId, "summary"],
		queryFn: () => projects.summary(projectId!),
	});

	// What is selected for a bulk edit, and what the last one did: cleared
	// when the filters change.
	const [selected, setSelected] = useState<Set<number>>(new Set());
	const [notice, setNotice] = useState("");
	const filters = params.toString();
	useEffect(() => {
		setSelected(new Set());
		setNotice("");
	}, [filters]);
	const toggle = (id: number) =>
		setSelected((s) => {
			const next = new Set(s);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	const refresh = () =>
		qc.invalidateQueries({ queryKey: ["catalog", projectId] });
	const edit = useMutation({
		mutationFn: (v: { id: number; fields: Record<string, unknown> }) =>
			assets.edit(projectId!, v.id, v.fields),
		onSettled: refresh,
	});
	const busyId = edit.isPending ? edit.variables?.id : undefined;

	const shown = data?.assets ?? [];
	const allShown = shown.length > 0 && shown.every((a) => selected.has(a.id));
	const need = summary.data?.counts.needSourceType;
	const notConfirmed = summary.data?.counts.notConfirmed;
	const selectAll = () =>
		setSelected(allShown ? new Set() : new Set(shown.map((a) => a.id)));

	return (
		<>
			<PageTitle
				title="Assets"
				description={
					<>
						The media your edits are made from
						{summary.data && (
							<>
								{" · "}
								{summary.data.counts.sources} in this project
								{need ? ` · ${need} need a source type` : ""}
								{notConfirmed ? ` · ${notConfirmed} not confirmed yet` : ""}
							</>
						)}
					</>
				}
				actions={
					<Link
						to="../media"
						relative="path"
						className={buttonClass("primary")}
					>
						Scan for new files
					</Link>
				}
			/>

			<div className="bg-card-bg border border-border rounded-xl p-4 space-y-4 mb-4">
				<div className="flex flex-wrap items-center gap-x-5 gap-y-3">
					<label className="flex-1 min-w-64">
						<span className="sr-only">Search</span>
						<input
							type="search"
							value={words}
							onChange={(e) => setWords(e.target.value)}
							placeholder="Search titles, notes, credits and file names"
							className="w-full h-10 bg-card-bg border border-border-strong rounded-lg px-3 text-sm text-text-primary"
						/>
					</label>
					<label className="flex items-center gap-2 text-sm">
						<span className="text-text-secondary">Kind</span>
						<select
							value={filter.kind ?? ""}
							onChange={(e) => set("kind", e.target.value || null)}
							className={SELECT}
						>
							<option value="">All kinds</option>
							{KINDS.map((k) => (
								<option key={k} value={k}>
									{KIND_LABEL[k] ?? k}
								</option>
							))}
						</select>
					</label>
					<label className="flex items-center gap-2 text-sm">
						<span className="text-text-secondary">Show</span>
						<select
							value={show}
							onChange={(e) =>
								setParams(withShow(params, e.target.value as Show))
							}
							className={SELECT}
						>
							{SHOW_OPTIONS.map((o) => (
								<option key={o.value} value={o.value}>
									{o.label}
								</option>
							))}
						</select>
					</label>
					<ViewChoice
						view={view}
						set={(v) => set("view", v === "list" ? null : v)}
					/>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-xs font-semibold uppercase tracking-[0.06em] text-text-secondary mr-1">
						Origin
					</span>
					<OriginChip
						label="All"
						n={data ? sum(data.byPosition) : undefined}
						pressed={!filter.position && filter.class !== "unknown"}
						onClick={() =>
							change((n) => {
								n.delete("position");
								n.delete("class");
							})
						}
					/>
					{(POSITIONS as Position[]).map((p) => (
						<OriginChip
							key={p.id}
							position={p.id}
							label={p.label}
							n={data?.byPosition[p.id]}
							pressed={filter.position === p.id}
							onClick={() =>
								change((n) => {
									n.delete("class");
									n.set("position", p.id);
								})
							}
						/>
					))}
					<label className="ml-auto flex items-center gap-2 text-sm text-text-primary cursor-pointer">
						<input
							type="checkbox"
							checked={!!filter.removed}
							onChange={(e) => set("removed", e.target.checked ? "1" : null)}
							className="size-4 accent-accent"
						/>
						Show files removed from the project
					</label>
				</div>
			</div>

			{selected.size > 0 && (
				<BulkBar
					projectId={projectId!}
					ids={[...selected]}
					clear={() => setSelected(new Set())}
					done={refresh}
					tell={setNotice}
				/>
			)}

			{isLoading && <Loading />}
			<Problem error={error ?? edit.error} />
			{data && (
				<>
					<div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 text-[13px] text-text-secondary">
						{view === "grid" && shown.length > 0 && (
							<label className="flex items-center gap-2 text-text-primary cursor-pointer">
								<input
									type="checkbox"
									checked={allShown}
									onChange={selectAll}
									className="size-4 accent-accent"
								/>
								Select every file shown
							</label>
						)}
						<span>
							{data.total === 0
								? ""
								: `${filter.offset! + 1}–${filter.offset! + shown.length} of ${data.total}`}
							{isFetching && " · updating…"}
						</span>
						<span role="status" className="font-semibold text-success">
							{notice}
						</span>
					</div>
					{data.total === 0 ? (
						<p className="bg-info-bg rounded-xl px-5 py-8 text-sm text-text-secondary text-center">
							{show === "unconfirmed"
								? "Nothing here is waiting to be confirmed."
								: "Nothing here with these filters. An origin with nothing in it is worth knowing too."}
						</p>
					) : view === "grid" ? (
						<ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
							{shown.map((a) => (
								<li key={a.id}>
									<GridCard
										asset={a}
										projectId={projectId!}
										selected={selected.has(a.id)}
										toggle={() => toggle(a.id)}
										busy={busyId === a.id}
										setClass={(c) =>
											edit.mutate({ id: a.id, fields: { origin_class: c } })
										}
									/>
								</li>
							))}
						</ul>
					) : (
						<div className="bg-card-bg border border-border rounded-xl overflow-x-auto">
							<table className="w-full text-sm">
								<thead>
									<tr className="text-left text-xs font-semibold uppercase tracking-[0.06em] text-text-secondary border-b border-border">
										<th className="pl-4 pr-2 py-3 w-10">
											<input
												type="checkbox"
												aria-label="Select every file shown"
												checked={allShown}
												onChange={selectAll}
												className="size-4 accent-accent"
											/>
										</th>
										<th className="px-2 py-3">File</th>
										<th className="px-2 py-3">Kind</th>
										<th className="px-2 py-3">Origin</th>
										<th className="px-2 py-3 pr-4">Source type</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-border">
									{shown.map((a) => (
										<Row
											key={a.id}
											asset={a}
											projectId={projectId!}
											large={view === "large"}
											selected={selected.has(a.id)}
											toggle={() => toggle(a.id)}
											busy={busyId === a.id}
											save={(fields) => edit.mutate({ id: a.id, fields })}
										/>
									))}
								</tbody>
							</table>
						</div>
					)}
					<Pager
						offset={filter.offset!}
						total={data.total}
						go={(offset) => {
							const next = new URLSearchParams(params);
							if (offset) next.set("offset", String(offset));
							else next.delete("offset");
							setParams(next);
						}}
					/>
				</>
			)}
			<p className="text-[13px] text-text-secondary mt-4">
				Changing a kind or source type here saves at once and goes into each
				file's history. To confirm many at once, show the files not confirmed
				yet, select them and press Confirm as shown. Open a file's name for
				everything else.
			</p>
		</>
	);
}

const sum = (by: Record<string, number>) =>
	Object.values(by).reduce((a, b) => a + b, 0);

function OriginChip({
	position,
	label,
	n,
	pressed,
	onClick,
}: {
	position?: string;
	label: string;
	n: number | undefined;
	pressed: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={pressed}
			onClick={onClick}
			className={`h-9 inline-flex items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold cursor-pointer border ${pressed ? "bg-text-primary text-card-bg border-text-primary" : "bg-card-bg text-text-primary border-border-strong/70 hover:border-accent"}`}
		>
			{position && (
				<span
					className="size-2.5 rounded-full"
					style={dotStyle(position)}
					aria-hidden="true"
				/>
			)}
			{label}
			{n !== undefined && (
				<span
					className={`font-normal tabular-nums ${pressed ? "opacity-80" : "text-text-secondary"}`}
				>
					{n}
				</span>
			)}
		</button>
	);
}

function ViewChoice({ view, set }: { view: View; set: (v: View) => void }) {
	const views: Array<[View, string, ReactNode]> = [
		["list", "List", <path key="l" d="M3 4.5h12M3 9h12M3 13.5h12" />],
		[
			"large",
			"List with large thumbnails",
			<g key="g">
				<rect x="2.5" y="3" width="5" height="4" rx="1" />
				<rect x="2.5" y="11" width="5" height="4" rx="1" />
				<path d="M10 5h5.5M10 13h5.5" />
			</g>,
		],
		[
			"grid",
			"Grid",
			<g key="g">
				<rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1" />
				<rect x="10" y="2.5" width="5.5" height="5.5" rx="1" />
				<rect x="2.5" y="10" width="5.5" height="5.5" rx="1" />
				<rect x="10" y="10" width="5.5" height="5.5" rx="1" />
			</g>,
		],
	];
	return (
		<div
			role="group"
			aria-label="View"
			className="flex gap-0.5 p-0.5 bg-info-bg rounded-lg"
		>
			{views.map(([v, label, icon]) => (
				<button
					key={v}
					type="button"
					aria-label={label}
					title={label}
					aria-pressed={view === v}
					onClick={() => set(v)}
					className={`size-9 rounded-md flex items-center justify-center cursor-pointer ${view === v ? "bg-card-bg text-text-primary shadow-[0_1px_3px_rgba(20,22,27,0.18)]" : "text-text-secondary hover:text-text-primary"}`}
				>
					<svg
						width="18"
						height="18"
						viewBox="0 0 18 18"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.7"
						aria-hidden="true"
					>
						{icon}
					</svg>
				</button>
			))}
		</div>
	);
}

function KindSelect({
	asset,
	busy,
	onChange,
}: {
	asset: AssetSummary;
	busy: boolean;
	onChange: (kind: string) => void;
}) {
	return (
		<select
			aria-label={`Kind of ${asset.displayTitle}`}
			value={asset.kind}
			disabled={busy}
			onChange={(e) => onChange(e.target.value)}
			className={SELECT}
		>
			{KINDS.map((k) => (
				<option key={k} value={k}>
					{KIND_LABEL[k] ?? k}
				</option>
			))}
		</select>
	);
}

function ClassSelect({
	asset,
	busy,
	onChange,
}: {
	asset: AssetSummary;
	busy: boolean;
	onChange: (cls: string) => void;
}) {
	const groups = [...new Set(CLASS_OPTIONS.map((o) => o.group))];
	const needs = asset.originClass === "unknown";
	return (
		<select
			aria-label={`Source type of ${asset.displayTitle}`}
			value={asset.originClass}
			disabled={busy}
			onChange={(e) => onChange(e.target.value)}
			className={`${SELECT} ${needs ? "border-unsaved bg-unsaved/10" : ""}`}
		>
			{groups.map((g) => (
				<optgroup key={g} label={g}>
					{CLASS_OPTIONS.filter((o) => o.group === g).map((o) => (
						<option key={o.value} value={o.value}>
							{o.label}
						</option>
					))}
				</optgroup>
			))}
		</select>
	);
}

function Badge({ asset }: { asset: AssetSummary }) {
	return (
		<OriginBadge
			originClass={asset.originClass}
			confirmed={asset.originClassConfirmed}
			aiAssisted={asset.aiAssisted}
			origin={asset.origin}
		/>
	);
}

function Row({
	asset,
	projectId,
	large,
	selected,
	toggle,
	busy,
	save,
}: {
	asset: AssetSummary;
	projectId: string;
	large: boolean;
	selected: boolean;
	toggle: () => void;
	busy: boolean;
	save: (fields: Record<string, unknown>) => void;
}) {
	return (
		<tr
			className={selected ? "bg-accent/5" : asset.removedAt ? "opacity-60" : ""}
		>
			<td className="pl-4 pr-2 py-2.5">
				<input
					type="checkbox"
					aria-label={`Select ${asset.displayTitle}`}
					checked={selected}
					onChange={toggle}
					className="size-4 accent-accent"
				/>
			</td>
			<td className="px-2 py-2.5 min-w-0">
				<div className="flex items-center gap-3 min-w-0">
					<Thumb
						asset={asset}
						projectId={projectId}
						size={large ? "large" : "small"}
					/>
					<span className="min-w-0">
						<Link
							to={String(asset.id)}
							className="link font-semibold break-words"
						>
							{asset.displayTitle}
						</Link>
						<span
							className="block font-mono text-xs text-text-secondary truncate max-w-[28rem]"
							title={asset.file ? `${asset.file.root}/${asset.file.path}` : ""}
						>
							{asset.file
								? `${asset.file.root} / ${asset.file.path}`
								: "no file on this machine"}
						</span>
						{asset.removedAt && (
							<span className="text-xs text-danger">removed</span>
						)}
					</span>
				</div>
			</td>
			<td className="px-2 py-2.5">
				<KindSelect
					asset={asset}
					busy={busy}
					onChange={(kind) => save({ kind })}
				/>
			</td>
			<td className="px-2 py-2.5 whitespace-nowrap">
				<Badge asset={asset} />
			</td>
			<td className="px-2 py-2.5 pr-4">
				<ClassSelect
					asset={asset}
					busy={busy}
					onChange={(c) => save({ origin_class: c })}
				/>
			</td>
		</tr>
	);
}

function GridCard({
	asset,
	projectId,
	selected,
	toggle,
	busy,
	setClass,
}: {
	asset: AssetSummary;
	projectId: string;
	selected: boolean;
	toggle: () => void;
	busy: boolean;
	setClass: (c: string) => void;
}) {
	return (
		<div
			className={`h-full rounded-xl overflow-hidden bg-card-bg border ${selected ? "border-2 border-accent" : "border-border"} ${asset.removedAt ? "opacity-60" : ""}`}
		>
			<div className="relative">
				<Thumb asset={asset} projectId={projectId} size="card" />
				<input
					type="checkbox"
					aria-label={`Select ${asset.displayTitle}`}
					checked={selected}
					onChange={toggle}
					className="absolute top-2.5 left-2.5 size-5 accent-accent"
				/>
				<span className="absolute top-2 right-2 text-[11px] font-semibold bg-card-bg/90 text-text-primary rounded-full px-2 py-0.5">
					{KIND_LABEL[asset.kind] ?? asset.kind}
				</span>
			</div>
			<div className="p-3 space-y-2">
				<Link
					to={String(asset.id)}
					className="link block text-sm font-semibold truncate"
					title={asset.displayTitle}
				>
					{asset.displayTitle}
				</Link>
				<Badge asset={asset} />
				<ClassSelect asset={asset} busy={busy} onChange={setClass} />
			</div>
		</div>
	);
}

/** A picture for an image file; a mark for video, sound and the rest. */
function Thumb({
	asset,
	projectId,
	size,
}: {
	asset: AssetSummary;
	projectId: string;
	size: "small" | "large" | "card";
}) {
	const [failed, setFailed] = useState(false);
	const kind = mediaKind(asset.file?.path);
	const box =
		size === "card"
			? "w-full aspect-video"
			: size === "large"
				? "w-24 h-16 rounded-lg"
				: "w-10 h-10 rounded-md";
	return (
		<span
			className={`${box} shrink-0 bg-info-bg flex items-center justify-center overflow-hidden text-text-secondary`}
		>
			{kind === "image" && asset.file && !failed ? (
				<img
					src={fileUrl(projectId, asset.file.sha256)}
					alt=""
					loading="lazy"
					className="w-full h-full object-cover"
					onError={() => setFailed(true)}
				/>
			) : (
				<MediaMark kind={kind} large={size !== "small"} />
			)}
		</span>
	);
}

function MediaMark({
	kind,
	large,
}: {
	kind: ReturnType<typeof mediaKind>;
	large: boolean;
}) {
	const s = large ? 28 : 18;
	return (
		<svg
			width={s}
			height={s}
			viewBox="0 0 26 26"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			aria-hidden="true"
		>
			{kind === "audio" ? (
				<path d="M5 10v6M9 7v12M13 4v18M17 9v8M21 11v4" />
			) : kind === "video" ? (
				<>
					<rect x="3" y="6" width="20" height="14" rx="2" />
					<path d="M11 10l5 3-5 3z" />
				</>
			) : kind === "image" ? (
				<>
					<rect x="3" y="5" width="20" height="16" rx="2" />
					<path d="M3 17l6-5 5 4 3-2 6 4" />
				</>
			) : (
				<path d="M7 3h8l5 5v15H7zM15 3v5h5" />
			)}
		</svg>
	);
}

/**
 * Kind and source type on every selected asset, or each one's source type
 * confirmed as it is: all or none are changed. A source type a person
 * chooses is a confirmed one, as on the asset page.
 */
function BulkBar({
	projectId,
	ids,
	clear,
	done,
	tell,
}: {
	projectId: string;
	ids: number[];
	clear: () => void;
	done: () => void;
	/** Says what was done, once the bar has gone. */
	tell: (words: string) => void;
}) {
	const [kind, setKind] = useState("");
	const [cls, setCls] = useState("");
	const apply = useMutation({
		mutationFn: (confirmOnly: boolean) =>
			assets.bulk(
				projectId,
				ids,
				confirmOnly
					? { origin_class_confirmed: true }
					: {
							...(kind ? { kind } : {}),
							...(cls
								? { origin_class: cls, origin_class_confirmed: true }
								: {}),
						},
			),
		onSuccess: (r, confirmOnly) => {
			tell(bulkDone(Object.keys(r.changed).length, confirmOnly));
			setKind("");
			setCls("");
			clear();
		},
		onSettled: done,
	});
	const groups = [...new Set(CLASS_OPTIONS.map((o) => o.group))];
	const BAR_SELECT =
		"h-9 bg-[#23262e] border border-[#4a505b] rounded-lg px-2 text-[13px] text-white";
	return (
		<div
			role="region"
			aria-label="Change the selected files"
			className="sticky top-3 z-10 mb-4 bg-header text-white rounded-xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2"
		>
			<span className="text-sm font-semibold">{ids.length} selected</span>
			<label className="flex items-center gap-2 text-sm text-[#c3c8d1]">
				Kind
				<select
					value={kind}
					onChange={(e) => setKind(e.target.value)}
					className={BAR_SELECT}
				>
					<option value="">Leave as is</option>
					{KINDS.map((k) => (
						<option key={k} value={k}>
							{KIND_LABEL[k] ?? k}
						</option>
					))}
				</select>
			</label>
			<label className="flex items-center gap-2 text-sm text-[#c3c8d1]">
				Source type
				<select
					value={cls}
					onChange={(e) => setCls(e.target.value)}
					className={BAR_SELECT}
				>
					<option value="">Leave as is</option>
					{groups.map((g) => (
						<optgroup key={g} label={g}>
							{CLASS_OPTIONS.filter((o) => o.group === g).map((o) => (
								<option key={o.value} value={o.value}>
									{o.label}
								</option>
							))}
						</optgroup>
					))}
				</select>
			</label>
			<span className="ml-auto flex items-center gap-2">
				<button
					type="button"
					onClick={clear}
					className="h-8 px-3 rounded-lg text-[13px] font-semibold text-white border border-[#4a505b] hover:border-white cursor-pointer"
				>
					Clear
				</button>
				<button
					type="button"
					onClick={() => apply.mutate(true)}
					disabled={apply.isPending}
					title="Mark each selected file's source type as checked, without changing it."
					className="h-8 px-3 rounded-lg text-[13px] font-semibold text-white border border-[#4a505b] hover:border-white cursor-pointer disabled:opacity-50 disabled:cursor-default"
				>
					{apply.isPending && apply.variables
						? "Confirming…"
						: "Confirm as shown"}
				</button>
				<Button
					size="sm"
					variant="primary"
					onClick={() => apply.mutate(false)}
					disabled={(!kind && !cls) || apply.isPending}
					why={
						!kind && !cls ? "Choose a kind or a source type first." : undefined
					}
				>
					{apply.isPending && !apply.variables
						? "Applying…"
						: `Apply to ${ids.length}`}
				</Button>
			</span>
			{apply.error && (
				<p role="alert" className="basis-full text-sm text-[#ffb4a8]">
					{(apply.error as Error).message} Nothing was changed.
				</p>
			)}
		</div>
	);
}

function Pager({
	offset,
	total,
	go,
}: {
	offset: number;
	total: number;
	go: (offset: number) => void;
}) {
	if (total <= PAGE) return null;
	return (
		<div className="flex gap-2 mt-3">
			<Button
				size="sm"
				disabled={offset === 0}
				onClick={() => go(Math.max(0, offset - PAGE))}
			>
				Previous
			</Button>
			<Button
				size="sm"
				disabled={offset + PAGE >= total}
				onClick={() => go(offset + PAGE)}
			>
				Next
			</Button>
		</div>
	);
}
