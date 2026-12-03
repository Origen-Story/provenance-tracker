// "Add a finished edit" on the Finished edits page: pick one of the
// project's files that is not a finished edit yet, newest video first, and
// it becomes one (is_output, through the asset edit with its history). The
// page then opens it. The same mark is undone at the foot of its details
// page, which moves it back to Assets.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { assets } from "../api.ts";
import { assetKey } from "../asset/shared.ts";
import { OriginBadge } from "../badge.tsx";
import { mediaKind } from "../labels.ts";
import { Button, Card, Loading, Problem } from "../ui.tsx";
import { pickOrder } from "./pick-order.ts";

/** The most files the picker asks for at once; a search narrows it. */
const MOST = 1000;

export default function AddFinishedEdit({
	projectId,
	onCancel,
}: {
	projectId: string;
	onCancel: () => void;
}) {
	const qc = useQueryClient();
	const navigate = useNavigate();
	const [q, setQ] = useState("");
	const search = q.trim();
	const found = useQuery({
		queryKey: ["catalog", projectId, "assets", "pick-edit", search],
		queryFn: async () => {
			const filter = { sources: true, q: search, limit: MOST };
			const first = await assets.list(projectId, filter);
			// The list comes oldest first: past the most, ask for the newest.
			return first.total > MOST
				? assets.list(projectId, { ...filter, offset: first.total - MOST })
				: first;
		},
	});
	const mark = useMutation({
		mutationFn: (id: number) => assets.edit(projectId, id, { is_output: true }),
		onSuccess: (r) => {
			qc.setQueryData(assetKey(projectId, r.asset.id), r.asset);
			qc.invalidateQueries({ queryKey: ["catalog", projectId, "assets"] });
			qc.invalidateQueries({ queryKey: ["catalog", projectId, "summary"] });
			navigate(`/catalog/${projectId}/outputs/${r.asset.id}`);
		},
	});
	const list = pickOrder(found.data?.assets ?? []);
	const total = found.data?.total ?? 0;
	const none = !found.isLoading && !found.error && total === 0;
	return (
		<Card className="space-y-3">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="add-edit" className="text-lg text-text-primary">
					Which file is the finished edit?
				</h2>
				<Button quiet onClick={onCancel}>
					Cancel
				</Button>
			</div>
			<p className="text-sm text-text-secondary">
				The film or mix you exported from your editor. Choosing it moves it out
				of Assets and onto this page.
			</p>
			<input
				autoFocus
				type="search"
				value={q}
				onChange={(e) => setQ(e.target.value)}
				placeholder="Search by name or words"
				aria-label="Search the project's files"
				className="w-full h-9 bg-card-bg border border-border-strong rounded-lg px-3 text-sm text-text-primary"
			/>
			{found.isLoading && <Loading />}
			<Problem error={found.error ?? mark.error} />
			{none && (
				<p className="bg-info-bg rounded-xl px-5 py-6 text-sm text-text-secondary text-center">
					{search
						? "Nothing matches. Every file that is not removed and not already a finished edit is searched."
						: "No files to choose from. Scan the project's media folders first; files already listed here, and removed ones, are not offered."}
				</p>
			)}
			{list.length > 0 && (
				<ul
					aria-labelledby="add-edit"
					className="max-h-96 overflow-y-auto border border-border rounded-lg divide-y divide-border"
				>
					{list.map((a) => (
						<li key={a.id}>
							<button
								type="button"
								onClick={() => mark.mutate(a.id)}
								disabled={mark.isPending}
								className="w-full text-left px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 hover:bg-card-hover cursor-pointer disabled:cursor-wait"
							>
								<span className="text-sm font-semibold text-text-primary">
									{a.displayTitle}
								</span>
								<OriginBadge
									originClass={a.originClass}
									confirmed={a.originClassConfirmed}
									aiAssisted={a.aiAssisted}
									origin={a.origin}
								/>
								<span className="text-xs text-text-secondary">
									{mediaKind(a.file?.path) ?? "file"}
								</span>
								{a.file && (
									<span className="basis-full text-xs text-text-secondary truncate">
										{a.file.root} / {a.file.path}
									</span>
								)}
							</button>
						</li>
					))}
				</ul>
			)}
			{total > list.length && (
				<p className="text-xs text-text-secondary">
					Showing {list.length} of {total}. Search to find the rest.
				</p>
			)}
			{mark.isPending && (
				<p role="status" className="text-sm text-text-secondary">
					Making it a finished edit…
				</p>
			)}
		</Card>
	);
}
