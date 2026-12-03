// One finished edit: its timeline and composition, the creator statement,
// signing, and the public export. A white band at the top says which edit it
// is, its origin and its versions, and holds the tabs; the tab is kept in
// the address.

import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { assets } from "./api.ts";
import { assetKey, str } from "./asset/shared.ts";
import { OriginBadge } from "./badge.tsx";
import CompositionTab from "./output/CompositionTab.tsx";
import ExportTab from "./output/ExportTab.tsx";
import SigningTab from "./output/SigningTab.tsx";
import StartFrom, { startedFromLink } from "./output/StartFrom.tsx";
import Revisions, { VersionsLine } from "./output/Revisions.tsx";
import StatementTab from "./output/StatementTab.tsx";
import { ownCut } from "./output/shared.tsx";
import { Loading, Problem } from "./ui.tsx";

const TABS = [
	{ id: "composition", label: "Composition" },
	{ id: "statement", label: "Statement" },
	{ id: "signing", label: "Signing" },
	{ id: "export", label: "Export" },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default function OutputPage() {
	const { projectId, assetId } = useParams();
	const id = Number(assetId);
	const p = projectId!;
	const [params, setParams] = useSearchParams();
	const tab: Tab =
		(TABS.find((t) => t.id === params.get("tab"))?.id as Tab) ?? "composition";
	const {
		data: asset,
		isLoading,
		error,
	} = useQuery({
		queryKey: assetKey(p, id),
		queryFn: () => assets.get(p, id),
	});
	if (isLoading) return <Loading />;
	if (error || !asset)
		return <Problem error={error ?? "This output could not be read"} />;
	const f = asset.fields;
	const cut = ownCut(asset);
	const fileName = (cut?.places.find((pl) => pl.live) ?? cut?.places[0])?.path
		.split("/")
		.pop();
	const title = str(f.title) || fileName || `Output ${asset.id}`;
	const started = startedFromLink(asset);
	const pick = (t: Tab) => {
		const next = new URLSearchParams(params);
		next.set("tab", t);
		setParams(next, { replace: true });
	};
	return (
		<div key={asset.id} className="space-y-4.5">
			<header className="-mx-8 -mt-10 mb-7 px-8 pt-5.5 bg-card-bg border-b border-border space-y-3.5">
				<div className="flex flex-wrap items-center gap-x-4.5 gap-y-2.5">
					<Link
						to={`/catalog/${p}/outputs`}
						className="link text-sm font-semibold flex items-center gap-1.5"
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
						Finished edits
					</Link>
					<span className="w-px h-5.5 bg-border" aria-hidden="true" />
					<h1 className="text-[26px] leading-tight text-text-primary break-words min-w-0">
						{title}
					</h1>
					<OriginBadge
						originClass={str(f.origin_class) || "unknown"}
						confirmed={!!f.origin_class_confirmed}
						aiAssisted={!!f.ai_assisted}
						origin={asset.origin}
						note={str(f.origin_class_note)}
					/>
					{str(f.public_title) && (
						<span className="text-[13px] text-text-secondary">
							shown publicly as “{str(f.public_title)}”
						</span>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
					{fileName && (
						<span className="font-mono text-[13px] text-text-primary/80">
							{fileName}
						</span>
					)}
					<VersionsLine projectId={p} asset={asset} />
					{started && (
						<span className="text-text-secondary">
							{started.type === "made_from" ? "Made from" : "Started from"}{" "}
							<Link
								to={`/catalog/${p}/outputs/${started.otherAssetId}`}
								className="link"
							>
								{started.otherTitle || `edit ${started.otherAssetId}`}
							</Link>
						</span>
					)}
					<Link to={`/catalog/${p}/assets/${asset.id}`} className="link">
						Its details, credits and files
					</Link>
				</div>
				<div
					role="tablist"
					aria-label="Finished edit"
					className="flex flex-wrap gap-x-7 mt-1"
				>
					{TABS.map((t) => (
						<button
							key={t.id}
							type="button"
							role="tab"
							id={`tab-${t.id}`}
							aria-selected={tab === t.id}
							aria-controls="tab-panel"
							onClick={() => pick(t.id)}
							className={`h-11 text-[15px] font-semibold border-b-3 -mb-px cursor-pointer ${tab === t.id ? "border-accent text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary"}`}
						>
							{t.label}
						</button>
					))}
				</div>
			</header>
			{!f.is_output && (
				<p className="text-sm text-warning">
					This asset is not marked as a finished edit. Mark it at the foot of
					its details page, or start it from an earlier edit below, to sign it
					as one.
				</p>
			)}
			{!started && asset.statements.length === 0 && (
				<StartFrom projectId={p} asset={asset} />
			)}
			<Revisions projectId={p} asset={asset} />
			<div
				id="tab-panel"
				role="tabpanel"
				aria-labelledby={`tab-${tab}`}
				className="space-y-4.5"
			>
				{tab === "composition" && (
					<CompositionTab projectId={p} asset={asset} />
				)}
				{tab === "statement" && <StatementTab projectId={p} asset={asset} />}
				{tab === "signing" && <SigningTab projectId={p} asset={asset} />}
				{tab === "export" && <ExportTab projectId={p} asset={asset} />}
			</div>
		</div>
	);
}
