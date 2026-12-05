// A new export of a film starts from an earlier finished edit (D50): one copy
// of its public details, credits, statement, thumbnail and clip classes, so
// they are not typed again. It is either the next revision of that edit or
// something made from it, a vertical cut, a trailer, a transcode (D60).
//
// It is asked where it matters (D99): when the file is added as a finished
// edit ("Add a finished edit" asks whether it is a new version of an earlier
// one), and at the top of the Statement tab's form, where the copied details
// go, until the edit has a statement. Only an earlier edit whose file name
// matches, versions set aside, is chosen for the person; otherwise they choose.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { assets, type AssetRecord, type AssetSummary } from "../api.ts";
import { assetKey, useTakeAnswer } from "../asset/shared.ts";
import { Button, Problem, Select } from "../ui.tsx";
import {
	earlierEdits,
	earlierLabel,
	fileNameOf,
	guessEarlier,
	type EditRelation,
} from "./earlier-edit.ts";

/** The earlier edit this one started from, as its next revision or made from it: the link's other side is its parent. */
export function startedFromLink(asset: AssetRecord) {
	return asset.relationships.find(
		(r) =>
			(r.type === "started_from" || r.type === "made_from") &&
			r.direction === "parent",
	);
}

/** The most finished edits offered to start from: the newest. */
const MOST = 200;

/** The project's finished edits other than this asset, newest first; undefined until read. */
export function useEarlierEdits(
	projectId: string,
	selfId: number,
): { earlier: AssetSummary[] | undefined; error: unknown } {
	const { data, error } = useQuery({
		queryKey: ["catalog", projectId, "assets", { outputs: true }],
		queryFn: async () => {
			const filter = { outputs: true, limit: MOST };
			const first = await assets.list(projectId, filter);
			// The list comes oldest first: past the most, ask for the newest.
			return first.total > MOST
				? assets.list(projectId, { ...filter, offset: first.total - MOST })
				: first;
		},
	});
	return {
		earlier: data ? earlierEdits(data.assets, selfId) : undefined,
		error,
	};
}

/** What is copied, said once for both places that offer it. */
export const COPIED_WORDS =
	"its public title, description, licence, credits, statement, thumbnail and the classes you gave its clips";

/** Next revision or made from it: a pair of radio buttons. */
export function RelationChoice({
	name,
	value,
	onChange,
	legend = "This edit is",
}: {
	/** The radio group's name, unique on the page. */
	name: string;
	value: EditRelation;
	onChange: (v: EditRelation) => void;
	legend?: string;
}) {
	return (
		<fieldset className="flex flex-col gap-1 text-sm text-text-primary">
			<legend className="text-sm font-semibold text-text-primary mb-1">
				{legend}
			</legend>
			<label className="flex items-center gap-2 cursor-pointer">
				<input
					type="radio"
					name={name}
					checked={value === "revision"}
					onChange={() => onChange("revision")}
				/>
				its next revision
			</label>
			<label className="flex items-center gap-2 cursor-pointer">
				<input
					type="radio"
					name={name}
					checked={value === "made_from"}
					onChange={() => onChange("made_from")}
				/>
				made from it (a vertical cut, a trailer, a transcode)
			</label>
		</fieldset>
	);
}

/** "No, it's a new film" in the Add dialog's choice. */
export const NEW_FILM = "new";

/**
 * The Add dialog's question, once a file is picked: is it a new version of
 * an earlier finished edit? Its earlier edits newest first, the name match
 * chosen, and "No, it's a new film". One button does the rest.
 */
export function EarlierEditQuestion({
	fileName,
	earlier,
	suggested,
	choice,
	onChoice,
	as,
	onAs,
	busy,
	onSubmit,
	onBack,
}: {
	fileName: string;
	earlier: readonly AssetSummary[];
	suggested: number | null;
	/** An earlier edit's id, NEW_FILM, or "" while nothing is chosen. */
	choice: string;
	onChoice: (v: string) => void;
	as: EditRelation;
	onAs: (v: EditRelation) => void;
	busy: boolean;
	onSubmit: () => void;
	onBack: () => void;
}) {
	const fromEarlier = choice !== "" && choice !== NEW_FILM;
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<p className="text-sm text-text-primary">
					<span className="text-text-secondary">File:</span>{" "}
					<span className="font-mono text-[13px]">{fileName}</span>
				</p>
				<Button quiet size="sm" onClick={onBack} disabled={busy}>
					Choose another file
				</Button>
			</div>
			<fieldset className="space-y-2">
				<legend className="text-[15px] font-semibold text-text-primary mb-1">
					Is this a new version of an earlier finished edit?
				</legend>
				<p className="text-sm text-text-secondary">
					If it is, {COPIED_WORDS} are copied into it once. Anything else stays
					separate, and either edit can change afterwards without the other.
				</p>
				<div className="max-h-64 overflow-y-auto border border-border rounded-lg divide-y divide-border">
					{earlier.map((a) => (
						<label
							key={a.id}
							className="flex items-center gap-2.5 px-3 py-2 text-sm text-text-primary cursor-pointer hover:bg-card-hover"
						>
							<input
								type="radio"
								name="earlier-edit"
								checked={choice === String(a.id)}
								onChange={() => onChoice(String(a.id))}
							/>
							{earlierLabel(a, suggested)}
						</label>
					))}
					<label className="flex items-center gap-2.5 px-3 py-2 text-sm text-text-primary cursor-pointer hover:bg-card-hover">
						<input
							type="radio"
							name="earlier-edit"
							checked={choice === NEW_FILM}
							onChange={() => onChoice(NEW_FILM)}
						/>
						No, it&apos;s a new film
					</label>
				</div>
			</fieldset>
			{fromEarlier && (
				<RelationChoice name="add-edit-as" value={as} onChange={onAs} />
			)}
			<Button
				variant="primary"
				onClick={onSubmit}
				disabled={choice === "" || busy}
				why={
					choice === "" && !busy
						? "Say whether it is a new version of an earlier edit, or a new film."
						: undefined
				}
			>
				{busy
					? "Making it a finished edit…"
					: fromEarlier
						? "Make it a finished edit and copy the details"
						: "Make it a finished edit"}
			</Button>
		</div>
	);
}

/**
 * The offer at the top of the Statement tab's form while the edit has no
 * statement: copy the details from an earlier version. Presentational; the
 * form holds the choice (CopyFromEarlier).
 */
export function CopyFromEarlierOffer({
	earlier,
	suggested,
	choice,
	onChoice,
	as,
	onAs,
	busy,
	waitFor,
	onCopy,
	error,
}: {
	earlier: readonly AssetSummary[];
	suggested: number | null;
	/** An earlier edit's id, or "" while none is chosen. */
	choice: string;
	onChoice: (v: string) => void;
	as: EditRelation;
	onAs: (v: EditRelation) => void;
	busy: boolean;
	/** Why it cannot copy yet (unsaved changes in the form), or nothing. */
	waitFor?: string;
	onCopy: () => void;
	error?: unknown;
}) {
	const why =
		waitFor ?? (choice === "" ? "Choose the earlier edit first." : undefined);
	return (
		<section
			aria-labelledby="copy-from-earlier"
			className="bg-info-bg rounded-xl px-4 py-3.5 space-y-3"
		>
			<div>
				<h3
					id="copy-from-earlier"
					className="text-[15px] font-semibold text-text-primary"
				>
					Copy the details from an earlier version
				</h3>
				<p className="text-[13px] text-text-secondary">
					A new export of a film you have finished before? Copy {COPIED_WORDS}{" "}
					into this one, once. Anything already filled in here is kept, and the
					two edits stay separate afterwards.
				</p>
			</div>
			<Select
				label="Earlier edit"
				value={choice}
				onChange={onChoice}
				options={[
					...(suggested === null
						? [{ value: "", label: "Choose an earlier edit…" }]
						: []),
					...earlier.map((a) => ({
						value: String(a.id),
						label: earlierLabel(a, suggested),
					})),
				]}
			/>
			<RelationChoice name="copy-from-as" value={as} onChange={onAs} />
			<Button
				onClick={onCopy}
				disabled={busy || !!why}
				why={busy ? undefined : why}
			>
				{busy ? "Copying…" : "Copy its details"}
			</Button>
			<Problem error={error} />
		</section>
	);
}

/**
 * The Statement tab's offer, with its state and its call: start-from, which
 * also marks the asset a finished edit (D50). Nothing when there is no
 * earlier edit, or once this one has a statement or started from one.
 */
export function CopyFromEarlier({
	projectId,
	asset,
	waitFor,
}: {
	projectId: string;
	asset: AssetRecord;
	waitFor?: string;
}) {
	const qc = useQueryClient();
	const take = useTakeAnswer(projectId, asset.id);
	const earlier = useEarlierEdits(projectId, asset.id).earlier ?? [];
	const ownName = fileNameOf(
		asset.contents
			.filter((c) => !c.signedCopy)
			.flatMap((c) => c.places.filter((p) => p.live).map((p) => p.path))
			.at(-1),
	);
	const suggested = guessEarlier(ownName, earlier);
	const [chosen, setChosen] = useState<string | null>(null);
	const [as, setAs] = useState<EditRelation>("revision");
	const choice = chosen ?? (suggested === null ? "" : String(suggested));
	const start = useMutation({
		mutationFn: () => assets.startFrom(projectId, asset.id, Number(choice), as),
		onSuccess: (answer) => {
			take(answer);
			// Its versions, and the earlier edit's, now include the link.
			qc.invalidateQueries({ queryKey: assetKey(projectId, asset.id) });
			qc.invalidateQueries({ queryKey: assetKey(projectId, Number(choice)) });
		},
	});
	if (
		earlier.length === 0 ||
		asset.statements.length > 0 ||
		startedFromLink(asset)
	)
		return null;
	return (
		<CopyFromEarlierOffer
			earlier={earlier}
			suggested={suggested}
			choice={choice}
			onChoice={setChosen}
			as={as}
			onAs={setAs}
			busy={start.isPending}
			waitFor={waitFor}
			onCopy={() => start.mutate()}
			error={start.error}
		/>
	);
}
