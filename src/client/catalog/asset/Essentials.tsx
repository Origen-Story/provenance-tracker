// How the asset was made: the two things every file needs, its kind and its
// source type, with the origin they give, whether a person has checked the
// source type, and (folded) why and whether an AI wrote its instructions.
// Classify proposes a source type from what it reads in the file; one a
// person sets is theirs and classify leaves it alone.

import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { originClassDef } from "@provenancetracker/core/origin-vocabulary.js";
import { assets, type AssetRecord } from "../api.ts";
import { CLASS_OPTIONS, KIND_LABEL, KINDS } from "../labels.ts";
import { OriginBadge } from "../badge.tsx";
import { Button, Checkbox, Problem, Select, TextArea } from "../ui.tsx";
import { useReportUnsaved } from "./dirty.tsx";
import { changedFields, str, useTakeAnswer } from "./shared.ts";

export const ESSENTIALS_ID = "how-it-was-made";

function recordedOf(asset: AssetRecord) {
	const f = asset.fields;
	return {
		kind: str(f.kind),
		origin_class: str(f.origin_class) || "unknown",
		origin_class_confirmed: !!f.origin_class_confirmed,
		origin_class_note: str(f.origin_class_note),
		ai_assisted: !!f.ai_assisted,
	};
}

const isDigital = (cls: string) =>
	(originClassDef(cls) as { position?: string })?.position === "digital";

export default function Essentials({
	projectId,
	asset,
	preview,
}: {
	projectId: string;
	asset: AssetRecord;
	/** The file itself, to look at or listen to while deciding. */
	preview?: ReactNode;
}) {
	const take = useTakeAnswer(projectId, asset.id);
	const f = asset.fields;
	const recorded = recordedOf(asset);
	const [draft, setDraft] = useState(recorded);
	const [note, setNote] = useState("");
	const changed = changedFields(recorded, draft);
	const count = Object.keys(changed).length;
	useReportUnsaved(ESSENTIALS_ID, count);
	// A source type picked here is checked unless the person says it is not.
	if ("origin_class" in changed && !("origin_class_confirmed" in changed))
		changed.origin_class_confirmed = draft.origin_class_confirmed;
	const save = useMutation({
		mutationFn: () => assets.edit(projectId, asset.id, changed, note.trim()),
		onSuccess: (r) => {
			take(r);
			setDraft(recordedOf(r.asset));
			setNote("");
		},
	});
	const set =
		<K extends keyof typeof recorded>(k: K) =>
		(v: (typeof recorded)[K]) => {
			setDraft((d) => ({ ...d, [k]: v }));
			save.reset();
		};
	const def = originClassDef(draft.origin_class) as { desc?: string };
	const source = str(f.origin_class_source);
	const ingredients = Array.isArray(f.origin_ingredient_classes)
		? (f.origin_ingredient_classes as string[])
		: [];
	const kinds = KINDS.includes(draft.kind) ? KINDS : [...KINDS, draft.kind];

	return (
		<section
			id={ESSENTIALS_ID}
			aria-labelledby={`${ESSENTIALS_ID}-title`}
			className={`bg-card-bg border rounded-xl p-6 space-y-5 scroll-mt-36 ${count ? "border-unsaved" : "border-border"}`}
		>
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id={`${ESSENTIALS_ID}-title`} className="text-lg text-text-primary">
					How it was made
				</h2>
				<span className="text-[13px] text-text-secondary">
					The two things every file needs. Everything below is optional.
				</span>
			</div>
			{preview}
			<div className="grid md:grid-cols-2 gap-4">
				<Select
					label="Kind"
					value={draft.kind}
					onChange={set("kind")}
					options={kinds.map((k) => ({ value: k, label: KIND_LABEL[k] ?? k }))}
				/>
				<Select
					label="Source type"
					value={draft.origin_class}
					onChange={(v) => {
						set("origin_class")(v);
						if (v !== recorded.origin_class)
							set("origin_class_confirmed")(true);
						// "Instructions written by AI" means something only for digital
						// work, and its box is hidden for any other source type; a tick
						// left behind would be refused.
						if (!isDigital(v)) set("ai_assisted")(false);
					}}
					options={CLASS_OPTIONS}
				/>
			</div>
			<div className="bg-info-bg rounded-xl px-4 py-3 space-y-1.5">
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
					<span className="font-semibold text-text-primary">Origin</span>
					<OriginBadge
						originClass={draft.origin_class}
						confirmed={draft.origin_class_confirmed}
						aiAssisted={draft.ai_assisted}
						note={draft.origin_class_note}
						signedBy={str(f.signed_by)}
						signerName={str(f.signer_name)}
					/>
					<span className="text-[13px] text-text-secondary">
						{source === "user"
							? "set by a person"
							: source
								? `proposed from what the file says (rule ${source})`
								: "not set"}
					</span>
				</div>
				{def.desc && (
					<p className="text-[13px] text-text-secondary">{def.desc}</p>
				)}
			</div>
			<Checkbox
				label="I have checked the source type"
				checked={draft.origin_class_confirmed}
				onChange={set("origin_class_confirmed")}
				hint="Until it is checked, the source type shows dashed, as a proposal."
			/>
			<details
				className="group"
				open={
					draft.ai_assisted ||
					!!draft.origin_class_note ||
					"origin_class_note" in changed ||
					"ai_assisted" in changed
				}
			>
				<summary className="cursor-pointer text-sm font-semibold text-accent hover:text-accent-hover list-none flex items-center gap-1.5">
					<FoldMark />
					More about how it was made
				</summary>
				<div className="mt-4 space-y-4 pl-5">
					<TextArea
						label="Reason for the source type (optional)"
						value={draft.origin_class_note}
						onChange={set("origin_class_note")}
						rows={2}
					/>
					{isDigital(draft.origin_class) && (
						<Checkbox
							label="Instructions written by AI"
							checked={draft.ai_assisted}
							onChange={set("ai_assisted")}
							hint="An AI model wrote the code or design file an ordinary program drew, such as motion graphics coded with an AI assistant. Moves the origin to Hybrid. Generative fill on part of a picture is a source type of its own: Edited with generative AI."
						/>
					)}
					{ingredients.length > 0 && (
						<p className="text-[13px] text-text-secondary">
							Made from material of these source types: {ingredients.join(", ")}
						</p>
					)}
				</div>
			</details>
			<div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
				{count > 0 ? (
					<>
						<span className="flex items-center gap-2 text-sm font-semibold text-warning">
							<span
								className="size-2.5 rounded-full bg-unsaved"
								aria-hidden="true"
							/>
							{count} unsaved change{count > 1 ? "s" : ""}
						</span>
						<input
							value={note}
							onChange={(e) => setNote(e.target.value)}
							placeholder="Why (optional, kept in the history)"
							aria-label="Why (optional, kept in the history)"
							className="flex-1 min-w-48 h-9 bg-card-bg border border-border-strong rounded-lg px-2.5 text-[13px] text-text-primary"
						/>
						<span className="ml-auto flex gap-2">
							<Button
								onClick={() => setDraft(recorded)}
								disabled={save.isPending}
							>
								Discard
							</Button>
							<Button
								variant="primary"
								onClick={() => save.mutate()}
								disabled={save.isPending}
							>
								{save.isPending ? "Saving…" : "Save"}
							</Button>
						</span>
					</>
				) : (
					<span className="text-sm text-text-secondary">
						{save.isSuccess ? "Saved." : "All changes saved"}
					</span>
				)}
			</div>
			<Problem error={save.error} />
		</section>
	);
}

/** The arrow on a folded section: right when closed, down when open. */
export function FoldMark() {
	return (
		<svg
			width="14"
			height="14"
			viewBox="0 0 14 14"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			aria-hidden="true"
			className="transition-transform group-open:rotate-90 shrink-0"
		>
			<path d="M5 3l4 4-4 4" />
		</svg>
	);
}
