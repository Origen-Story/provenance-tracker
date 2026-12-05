// Who made the asset, and for whom: one row per credit.

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { IDENTIFIER_SCHEMES } from "@provenancetracker/core/catalog/identifiers.ts";
import { assets, type AssetRecord, type Credit } from "../api.ts";
import { changedUnderneathWords, useDraft } from "../draft.ts";
import {
	Button,
	Card,
	ChangedUnderneath,
	Problem,
	Select,
	TextField,
} from "../ui.tsx";
import { useTakeAnswer } from "./shared.ts";

/**
 * An identifier for who is credited, beside the name: which kind it is, and
 * the identifier. A kind set elsewhere that is not one of the suggestions is
 * still offered, so saving the row does not lose it.
 */
function IdentifierFields({
	scheme,
	identifier,
	onScheme,
	onIdentifier,
}: {
	scheme: string;
	identifier: string;
	onScheme: (v: string) => void;
	onIdentifier: (v: string) => void;
}) {
	const known = IDENTIFIER_SCHEMES.find((s) => s.scheme === scheme);
	return (
		<div className="grid md:grid-cols-3 gap-2">
			<Select
				label="Profile link or ID (optional)"
				value={scheme}
				onChange={(v) => {
					onScheme(v);
					if (!v) onIdentifier("");
				}}
				options={[
					{ value: "", label: "None" },
					...IDENTIFIER_SCHEMES.map((s) => ({
						value: s.scheme,
						label: s.label,
					})),
					...(scheme && !known ? [{ value: scheme, label: scheme }] : []),
				]}
			/>
			{!scheme && (
				<p className="md:col-span-2 self-end text-[13px] text-text-secondary pb-2">
					Tells two people with the same name apart: a public profile, a
					website, or an ID such as ORCID or ISNI. Kept in the catalog; not yet
					written into signed copies.
				</p>
			)}
			{scheme && (
				<div className="md:col-span-2">
					<TextField
						label={known ? `Their ${known.label}` : "The identifier"}
						value={identifier}
						onChange={onIdentifier}
						placeholder={known?.example}
					/>
				</div>
			)}
		</div>
	);
}

export default function Credits({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	return (
		<Card bare className="space-y-3">
			{asset.credits.length === 0 && (
				<p className="text-sm text-text-secondary">No credits yet.</p>
			)}
			{asset.credits.map((c) => (
				<CreditRow
					key={c.id}
					projectId={projectId}
					assetId={asset.id}
					credit={c}
				/>
			))}
			<AddCredit projectId={projectId} assetId={asset.id} />
		</Card>
	);
}

function CreditRow({
	projectId,
	assetId,
	credit,
}: {
	projectId: string;
	assetId: number;
	credit: Credit;
}) {
	const take = useTakeAnswer(projectId, assetId);
	// Follows the saved credit when another tab changes it (draft.ts).
	const { draft, setDraft, reset, changedUnderneath } = useDraft(
		creditValues(credit),
	);
	const changed = Object.fromEntries(
		Object.entries(draft).filter(
			([k, v]) => v !== credit[k as keyof typeof draft],
		),
	);
	const save = useMutation({
		mutationFn: () => assets.editCredit(projectId, assetId, credit.id, changed),
		onSuccess: (r) => {
			take(r);
			// As saved: a scheme is kept in lower case, each value trimmed.
			const now = r.asset.credits.find((c) => c.id === credit.id);
			if (now) reset(creditValues(now));
		},
	});
	const remove = useMutation({
		mutationFn: () => assets.removeCredit(projectId, assetId, credit.id),
		onSuccess: take,
	});
	const set = (k: keyof typeof draft) => (v: string) =>
		setDraft((d) => ({ ...d, [k]: v }));
	return (
		<div className="border-b border-border pb-3 space-y-2">
			<div className="grid md:grid-cols-3 gap-2">
				<TextField label="Role" value={draft.role} onChange={set("role")} />
				<TextField label="Name" value={draft.name} onChange={set("name")} />
				<TextField
					label="On behalf of"
					value={draft.on_behalf_of}
					onChange={set("on_behalf_of")}
				/>
			</div>
			<IdentifierFields
				scheme={draft.identifier_scheme}
				identifier={draft.identifier}
				onScheme={set("identifier_scheme")}
				onIdentifier={set("identifier")}
			/>
			{credit.stated_by && (
				<p className="text-xs text-text-secondary">
					Stated by {credit.stated_by}
				</p>
			)}
			<div className="flex gap-2">
				<Button
					onClick={() => save.mutate()}
					disabled={!Object.keys(changed).length || save.isPending}
				>
					Save
				</Button>
				<Button
					quiet
					onClick={() => remove.mutate()}
					disabled={remove.isPending}
				>
					Remove this credit
				</Button>
			</div>
			<ChangedUnderneath
				words={
					changedUnderneath.length
						? changedUnderneathWords("credit")
						: undefined
				}
			/>
			<Problem error={save.error ?? remove.error} />
		</div>
	);
}

function creditValues(credit: Credit) {
	return {
		role: credit.role,
		name: credit.name,
		on_behalf_of: credit.on_behalf_of,
		identifier_scheme: credit.identifier_scheme,
		identifier: credit.identifier,
	};
}

function AddCredit({
	projectId,
	assetId,
}: {
	projectId: string;
	assetId: number;
}) {
	const take = useTakeAnswer(projectId, assetId);
	const empty = {
		role: "",
		name: "",
		on_behalf_of: "",
		identifier_scheme: "",
		identifier: "",
	};
	const [draft, setDraft] = useState(empty);
	const add = useMutation({
		mutationFn: () => assets.addCredit(projectId, assetId, draft),
		onSuccess: (r) => {
			take(r);
			setDraft(empty);
		},
	});
	const set = (k: keyof typeof draft) => (v: string) => {
		setDraft((d) => ({ ...d, [k]: v }));
		add.reset();
	};
	return (
		<form
			className="space-y-2"
			onSubmit={(e) => {
				e.preventDefault();
				if (draft.name.trim()) add.mutate();
			}}
		>
			<h4 className="text-sm font-medium text-text-secondary">Add a credit</h4>
			<div className="grid md:grid-cols-3 gap-2">
				<TextField
					label="Role"
					value={draft.role}
					onChange={set("role")}
					placeholder="Photographer"
				/>
				<TextField label="Name" value={draft.name} onChange={set("name")} />
				<TextField
					label="On behalf of"
					value={draft.on_behalf_of}
					onChange={set("on_behalf_of")}
				/>
			</div>
			<IdentifierFields
				scheme={draft.identifier_scheme}
				identifier={draft.identifier}
				onScheme={set("identifier_scheme")}
				onIdentifier={set("identifier")}
			/>
			<Button type="submit" disabled={!draft.name.trim() || add.isPending}>
				Add
			</Button>
			<Problem error={add.error} />
		</form>
	);
}
