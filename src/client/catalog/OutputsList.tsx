// The project's finished edits, each with how far it has got (a timeline, a
// statement, a signed copy), and what signs them on this machine (set up in
// Settings). "Add a finished edit" picks one of the project's files to be one.

import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { assets, type AssetRecord } from "./api.ts";
import { assetKey } from "./asset/shared.ts";
import { OriginBadge } from "./badge.tsx";
import AddFinishedEdit from "./output/AddFinishedEdit.tsx";
import { currentTimeline } from "./output/shared.tsx";
import { SignsAs } from "./output/SigningTab.tsx";
import {
	Button,
	Card,
	CardLink,
	Chevron,
	Loading,
	PageTitle,
	Problem,
	Section,
	Status,
	when,
} from "./ui.tsx";
import { newestFirst } from "./outputs-order.ts";

export default function OutputsList() {
	const { projectId } = useParams();
	const p = projectId!;
	const [adding, setAdding] = useState(false);
	const list = useQuery({
		queryKey: ["catalog", p, "assets", { outputs: true }],
		queryFn: () => assets.list(p, { outputs: true, limit: 200 }),
	});
	// Newest first: the edit being worked on is usually the latest one.
	const edits = newestFirst(list.data?.assets ?? []);
	// Few edits per project: each one's record says how far it has got.
	const records = useQueries({
		queries: edits.map((a) => ({
			queryKey: assetKey(p, a.id),
			queryFn: () => assets.get(p, a.id),
		})),
	});
	return (
		<div className="max-w-4xl space-y-8">
			<PageTitle
				title="Finished edits"
				description="The edits made from this project's assets: import each one's timeline, write its statement, sign it, and export it for a public page."
				actions={
					!adding && (
						<Button variant="primary" onClick={() => setAdding(true)}>
							Add a finished edit
						</Button>
					)
				}
			/>
			{adding && (
				<AddFinishedEdit projectId={p} onCancel={() => setAdding(false)} />
			)}
			<Section title="Edits">
				{list.isLoading && <Loading />}
				<Problem error={list.error} />
				{list.data && list.data.assets.length === 0 && (
					<Card>
						<p className="text-sm text-text-secondary">
							None yet. Press “Add a finished edit” and choose the film or sound
							you exported from your editor.
						</p>
					</Card>
				)}
				<div className="space-y-2">
					{edits.map((a, n) => {
						const r = records[n]?.data;
						return (
							<CardLink
								key={a.id}
								to={`/catalog/${p}/outputs/${a.id}`}
								className="p-4 flex items-center gap-3"
							>
								<div className="flex-1 min-w-0">
									<div className="flex flex-wrap items-center gap-3">
										<span className="font-semibold text-text-primary">
											{a.displayTitle}
										</span>
										<OriginBadge
											originClass={a.originClass}
											confirmed={a.originClassConfirmed}
											aiAssisted={a.aiAssisted}
											origin={a.origin}
										/>
										<span className="ml-auto text-xs text-text-secondary">
											changed {when(a.updatedAt)}
										</span>
									</div>
									{a.file && (
										<p className="text-xs text-text-secondary mt-1 truncate">
											{a.file.root} / {a.file.path}
										</p>
									)}
									{r && <Progress record={r} />}
								</div>
								<Chevron />
							</CardLink>
						);
					})}
				</div>
			</Section>
			<SignsAs projectId={p} />
		</div>
	);
}

function Progress({ record: r }: { record: AssetRecord }) {
	const { current } = currentTimeline(r);
	const signed = r.signatures.filter((s) => s.kind === "output");
	const last = signed[signed.length - 1];
	return (
		<div className="flex flex-wrap gap-2 mt-2">
			<Status ok={!!current}>
				{current ? "timeline imported" : "no timeline"}
			</Status>
			<Status ok={r.statements.length > 0}>
				{r.statements.length ? "statement saved" : "no statement"}
			</Status>
			<Status ok={!!last}>
				{last
					? `signed v${last.version}, ${when(last.signedAt)}`
					: "not signed"}
			</Status>
		</div>
	);
}
