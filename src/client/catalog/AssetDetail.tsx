// One asset, in tiers: how it was made (the two things every file needs),
// then folded sections for its details, links, and files and history, a
// rarely needed fold to make it a finished edit (or a source again), and
// last a red zone to remove it. On the side, what its own Content
// Credentials say, signing, and the file. Each form saves on its own, under
// the person's name with its history; the header says where anything is
// unsaved.

import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { assets, fileUrl, type AssetRecord } from "./api.ts";
import { OriginBadge } from "./badge.tsx";
import { bytes, KIND_LABEL, mediaKind } from "./labels.ts";
import {
	Button,
	Fold,
	FoldMark,
	InfoPanel,
	Loading,
	Problem,
	when,
} from "./ui.tsx";
import Credits from "./asset/Credits.tsx";
import DetailsForm, { filledOf } from "./asset/DetailsForm.tsx";
import { DirtyProvider, type Unsaved } from "./asset/dirty.tsx";
import Essentials from "./asset/Essentials.tsx";
import Files, { CredentialsSummary } from "./asset/Files.tsx";
import Generation from "./asset/Generation.tsx";
import History from "./asset/History.tsx";
import Links from "./asset/Links.tsx";
import SignSidecar from "./asset/SignSidecar.tsx";
import { assetKey, str, useTakeAnswer } from "./asset/shared.ts";
import type { ReactNode } from "react";

/** The page's sticky header's height: the forms' save bars stick below it. */
const STRIP = 72;

export default function AssetDetail() {
	const { projectId, assetId } = useParams();
	const id = Number(assetId);
	const {
		data: asset,
		isLoading,
		error,
	} = useQuery({
		queryKey: assetKey(projectId!, id),
		queryFn: () => assets.get(projectId!, id),
	});
	if (isLoading) return <Loading />;
	if (error || !asset)
		return <Problem error={error ?? "This asset could not be read"} />;
	const f = asset.fields;
	const fileName = asset.contents[0]?.places[0]?.path.split("/").pop();
	const title = str(f.title) || fileName || `Asset ${asset.id}`;
	const p = projectId!;
	const removed = !!f.removed_at;
	const filled = filledOf(asset);
	const changes = asset.history.length;

	return (
		<DirtyProvider key={asset.id}>
			{(unsaved) => (
				<div style={{ ["--sticky-offset" as string]: `${STRIP}px` }}>
					<Strip
						title={title}
						asset={asset}
						fileName={fileName}
						unsaved={unsaved}
					/>
					{removed && <Removed projectId={p} asset={asset} />}
					<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
						<div className="space-y-4 min-w-0">
							<Essentials
								projectId={p}
								asset={asset}
								preview={<Preview projectId={p} asset={asset} />}
							/>
							<Fold
								id="details"
								title="Details"
								hint="Title, description, dates, credits and generation details"
								aside={`${filled.filled} of ${filled.of} filled`}
								open={unsaved.some(
									(u) => u.id === "details" || u.id === "generation",
								)}
							>
								<DetailsForm projectId={p} asset={asset} />
								<SubFold
									title="Credits"
									count={asset.credits.length}
									open={asset.credits.length > 0}
								>
									<Credits projectId={p} asset={asset} />
								</SubFold>
								{(str(f.kind) === "generated" || asset.generation) && (
									<SubFold
										title="Generation details"
										note="tool, model, prompt"
									>
										<Generation projectId={p} asset={asset} />
									</SubFold>
								)}
							</Fold>
							<Fold
								id="links"
								title="Links to other assets"
								hint={linksHint(asset)}
							>
								<Links projectId={p} asset={asset} />
							</Fold>
							<Fold
								id="files"
								title="Files and history"
								hint={`${asset.contents.length} file${asset.contents.length === 1 ? "" : "s"} · ${changes} change${changes === 1 ? "" : "s"}`}
							>
								<div className="px-5 pb-5 space-y-6">
									<Files projectId={p} asset={asset} />
									<div>
										<h3 className="text-sm font-semibold text-text-primary mb-2">
											History
										</h3>
										<History asset={asset} />
									</div>
								</div>
							</Fold>
							{!removed && <FinishedEditMark projectId={p} asset={asset} />}
							{!removed && <RemoveZone projectId={p} asset={asset} />}
						</div>
						<aside className="space-y-4">
							<section
								aria-labelledby="own-credentials"
								className="bg-card-bg border border-border rounded-xl p-5"
							>
								<h2
									id="own-credentials"
									className="text-base text-text-primary mb-3"
								>
									Its own Content Credentials
								</h2>
								<CredentialsSummary asset={asset} />
							</section>
							<section
								aria-labelledby="signing"
								className="bg-card-bg border border-border rounded-xl"
							>
								<h2
									id="signing"
									className="text-base text-text-primary px-5 pt-5"
								>
									{f.is_output ? "Timeline and signing" : "Signing"}
								</h2>
								{f.is_output ? (
									<OutputSummary projectId={p} asset={asset} />
								) : (
									<SignSidecar projectId={p} asset={asset} />
								)}
							</section>
							<FileFacts asset={asset} />
						</aside>
					</div>
				</div>
			)}
		</DirtyProvider>
	);
}

function linksHint(asset: AssetRecord): string {
	const n = asset.relationships.length;
	return n
		? `${n} link${n === 1 ? "" : "s"}: what it was made from, and what uses it`
		: "What it was made from, and what uses it";
}

/** The page's header: back, what it is, and anything unsaved below. Sticky. */
function Strip({
	title,
	asset,
	fileName,
	unsaved,
}: {
	title: string;
	asset: AssetRecord;
	fileName: string | undefined;
	unsaved: Unsaved[];
}) {
	const f = asset.fields;
	const total = unsaved.reduce((n, u) => n + u.count, 0);
	return (
		<div
			className="sticky top-0 z-20 -mx-8 -mt-10 px-8 mb-6 bg-app-bg/95 backdrop-blur border-b border-border flex flex-wrap items-center gap-x-4 gap-y-2"
			style={{ minHeight: STRIP }}
		>
			<Link
				to=".."
				relative="path"
				className="link text-sm flex items-center gap-1"
			>
				<svg
					width="16"
					height="16"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.8"
					aria-hidden="true"
				>
					<path d="M10 3L5 8l5 5" />
				</svg>
				Assets
			</Link>
			<span className="w-px h-6 bg-border" aria-hidden="true" />
			<h1 className="text-2xl text-text-primary min-w-0 truncate">{title}</h1>
			<OriginBadge
				originClass={str(f.origin_class) || "unknown"}
				confirmed={!!f.origin_class_confirmed}
				aiAssisted={!!f.ai_assisted}
				origin={asset.origin}
				note={str(f.origin_class_note)}
				signedBy={str(f.signed_by)}
				signerName={str(f.signer_name)}
			/>
			<span className="text-sm text-text-secondary">
				{KIND_LABEL[str(f.kind)] ?? str(f.kind)}
				{str(f.code) && ` · ${str(f.code)}`}
			</span>
			{!f.is_output && !f.removed_at && mediaKind(fileName) === "video" && (
				<Link
					to={`../../outputs/${asset.id}`}
					relative="path"
					className="link text-sm"
				>
					A new export? Make it a finished edit
				</Link>
			)}
			{!!f.is_output && (
				<Link
					to={`../../outputs/${asset.id}`}
					relative="path"
					className="link text-sm"
				>
					Its timeline and signing
				</Link>
			)}
			<span className="grow" />
			{total > 0 ? (
				<span role="status" className="flex items-center gap-2 text-sm">
					<span
						className="size-2.5 rounded-full bg-unsaved"
						aria-hidden="true"
					/>
					<span className="font-semibold text-warning">
						{total} unsaved change{total > 1 ? "s" : ""} in
					</span>
					{unsaved.map((u, i) => (
						<span key={u.id}>
							<a href={`#${u.id}`} className="link font-semibold">
								{u.label}
							</a>
							{i < unsaved.length - 1 ? "," : ""}
						</span>
					))}
				</span>
			) : (
				<span className="text-sm text-text-secondary">
					Changed {when(asset.updatedAt)}
				</span>
			)}
		</div>
	);
}

/** A section of the page that folds: a bar to open it, its contents below. */
function SubFold({
	title,
	count,
	note,
	open,
	children,
}: {
	title: string;
	count?: number;
	note?: string;
	open?: boolean;
	children: ReactNode;
}) {
	return (
		<details open={open} className="group border-t border-border">
			<summary className="list-none cursor-pointer flex items-center gap-2 px-5 py-3 text-sm font-semibold text-accent hover:text-accent-hover">
				<FoldMark />
				{title}
				{count !== undefined && (
					<span className="font-normal text-text-secondary">{count}</span>
				)}
				{note && (
					<span className="font-normal text-text-secondary">{note}</span>
				)}
			</summary>
			{children}
		</details>
	);
}

/**
 * Whether this file is a finished edit, folded low on the page: a new export
 * is usually added from the Finished edits page, so this is for the rare
 * file marked the wrong way. Marking it moves it from Assets to Finished
 * edits and opens it there; unmarking moves it back.
 */
function FinishedEditMark({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const take = useTakeAnswer(projectId, asset.id);
	const navigate = useNavigate();
	const isOutput = !!asset.fields.is_output;
	const mark = useMutation({
		mutationFn: (to: boolean) =>
			assets.edit(projectId, asset.id, { is_output: to }),
		onSuccess: (r, to) => {
			take(r);
			if (to) navigate(`/catalog/${projectId}/outputs/${asset.id}`);
		},
	});
	return (
		<Fold
			id="finished-edit"
			title={isOutput ? "A finished edit" : "Is this a finished edit?"}
			hint={
				isOutput
					? "Listed in Finished edits, not in Assets"
					: "Rarely needed: for a film or mix you exported"
			}
		>
			<div className="p-5 flex flex-wrap items-center gap-4">
				<p className="flex-1 min-w-60 text-sm text-text-secondary">
					{isOutput
						? "This file is a finished edit, so it is listed in Finished edits and not in Assets. Making it a source again moves it back to Assets. Its timelines, statement and signed copies are kept."
						: "A finished edit is a film or mix made from the project's other files, signed with them as its sources. Marking this file as one moves it out of Assets and into Finished edits. A new export is usually added from the Finished edits page instead."}
				</p>
				<Button
					disabled={mark.isPending}
					onClick={() => mark.mutate(!isOutput)}
				>
					{isOutput ? "Make it a source again" : "Mark as a finished edit"}
				</Button>
				<div className="basis-full">
					<Problem error={mark.error} />
				</div>
			</div>
		</Fold>
	);
}

/** The red zone at the foot of the page. The file stays on disk. */
function RemoveZone({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const take = useTakeAnswer(projectId, asset.id);
	const remove = useMutation({
		mutationFn: () => assets.remove(projectId, asset.id),
		onSuccess: take,
	});
	return (
		<section
			aria-labelledby="remove-title"
			className="border border-danger/40 bg-danger/5 rounded-xl p-5 flex flex-wrap items-center gap-4 mt-8"
		>
			<span className="flex-1 min-w-60">
				<h2 id="remove-title" className="text-base text-danger">
					Remove from the project
				</h2>
				<span className="block text-[13px] text-text-secondary mt-1">
					The file stays on disk. It is hidden from lists and from new timeline
					matches; its record and history are kept, and you can bring it back.
				</span>
			</span>
			<Button
				variant="danger"
				disabled={remove.isPending}
				onClick={() => {
					if (
						confirm(
							"Remove this asset from the project? Its file is not touched, and it can be restored.",
						)
					)
						remove.mutate();
				}}
			>
				Remove…
			</Button>
			<div className="basis-full">
				<Problem error={remove.error} />
			</div>
		</section>
	);
}

/** Once removed: say so at the top, with the way back. */
function Removed({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const take = useTakeAnswer(projectId, asset.id);
	const restore = useMutation({
		mutationFn: () => assets.restore(projectId, asset.id),
		onSuccess: take,
	});
	return (
		<div
			role="status"
			className="mb-6 border border-danger/40 bg-danger/5 rounded-xl px-5 py-4 flex flex-wrap items-center gap-4"
		>
			<p className="flex-1 text-sm text-danger">
				Removed {when(str(asset.fields.removed_at))}. It is hidden from lists;
				its files are untouched.
			</p>
			<Button onClick={() => restore.mutate()} disabled={restore.isPending}>
				Bring it back
			</Button>
			<div className="basis-full">
				<Problem error={restore.error} />
			</div>
		</div>
	);
}

function Preview({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const current = asset.contents.find(
		(c) => !c.signedCopy && c.places.some((p) => p.live),
	);
	const place = current?.places.find((p) => p.live);
	const kind = mediaKind(place?.path);
	if (!current || !kind) return null;
	const src = fileUrl(projectId, current.sha256);
	return (
		<div className="rounded-xl bg-header flex justify-center overflow-hidden">
			{kind === "image" && (
				<img src={src} alt="" className="max-h-[22rem] object-contain" />
			)}
			{kind === "video" && (
				<video
					src={src}
					controls
					preload="metadata"
					className="max-h-[22rem] w-full"
				/>
			)}
			{kind === "audio" && (
				<audio src={src} controls preload="metadata" className="w-full m-3" />
			)}
		</div>
	);
}

/** The current file: where it is, what it is, and its fingerprint. */
function FileFacts({ asset }: { asset: AssetRecord }) {
	const current = asset.contents.find((c) => !c.signedCopy);
	const place = current?.places.find((p) => p.live);
	const t = current?.technical ?? {};
	const facts = [
		t.width && t.height ? `${t.width}×${t.height}` : "",
		t.duration_seconds ? `${Number(t.duration_seconds).toFixed(1)} s` : "",
		t.sample_rate ? `${Number(t.sample_rate) / 1000} kHz` : "",
		current ? bytes(current.size) : "",
	].filter(Boolean);
	return (
		<InfoPanel className="space-y-2">
			<h2 className="text-base text-text-primary">File</h2>
			{!current && (
				<p className="text-sm text-text-secondary">No file recorded.</p>
			)}
			{current && (
				<>
					<p className="font-mono text-[13px] text-text-primary break-all">
						{place ? `${place.root} / ${place.path}` : "Not on this machine"}
					</p>
					{facts.length > 0 && (
						<p className="text-sm text-text-secondary">{facts.join(" · ")}</p>
					)}
					<p
						className="font-mono text-xs text-text-secondary"
						title={current.sha256}
					>
						SHA-256 {current.sha256.slice(0, 8)}…{current.sha256.slice(-4)}
					</p>
				</>
			)}
		</InfoPanel>
	);
}

/** A finished edit's timeline, statement and signings, managed on its own page. */
function OutputSummary({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	return (
		<div className="p-5 space-y-2 text-sm">
			<Link to={`/catalog/${projectId}/outputs/${asset.id}`} className="link">
				Open its timeline, statement and signing
			</Link>
			{asset.timelines.length === 0 && (
				<p className="text-text-secondary">No timeline imported yet.</p>
			)}
			{asset.timelines.map((t) => (
				<p key={t.id}>
					Timeline{" "}
					<span className="text-text-primary">
						{t.sequenceName || t.fileName}
					</span>{" "}
					<span className="text-text-secondary">
						imported {when(t.importedAt)}
					</span>
				</p>
			))}
			{asset.signatures.map((s) => (
				<p key={s.id}>
					Signed v{s.version} ({s.kind === "asset" ? "sidecar" : "signed copy"})
					by {s.signerName || "an unnamed signer"}{" "}
					<span className="text-text-secondary">
						{when(s.signedAt)} · {s.status || "read back"}
						{s.timestamped && " · time-stamped"}
					</span>
				</p>
			))}
		</div>
	);
}
