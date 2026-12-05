// The public export of a signed copy: the JSON file a public page shows.
// It is made from that signing's record, so it shows what is in that file,
// not the timeline as it is now.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { outputs, type AssetRecord } from "../api.ts";
import { assetKey } from "../asset/shared.ts";
import { changedUnderneathWords, useDraft } from "../draft.ts";
import { bytes, SIGNED_STATUS } from "../labels.ts";
import {
	Button,
	buttonClass,
	Card,
	ChangedUnderneath,
	Fold,
	Loading,
	Problem,
	Select,
	TextField,
	when,
} from "../ui.tsx";
import { fmtClock } from "./strip.tsx";

export default function ExportTab({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const signed = asset.signatures
		.filter((s) => s.kind === "output")
		.slice()
		.reverse();
	const [chosen, setChosen] = useState<number | null>(null);
	const selected = chosen ?? signed[0]?.id ?? null;
	const e = useQuery({
		queryKey: [...assetKey(projectId, asset.id), "export", selected],
		queryFn: () => outputs.publicExport(projectId, selected!),
		enabled: selected != null,
		retry: false,
	});
	if (signed.length === 0)
		return (
			<Card>
				<p className="text-sm text-text-secondary">
					Sign the edit on the Signing tab first. The public export is made from
					a signed copy.
				</p>
			</Card>
		);
	const d = e.data;
	const untitled =
		d?.ingredients.filter((i) => i.title === i.fileName).length ?? 0;
	const chosenOne = signed.find((s) => s.id === selected);
	return (
		<div className="space-y-4.5">
			<section
				aria-labelledby="export-web"
				className="bg-card-bg border border-border rounded-xl p-6 space-y-4"
			>
				<h2 id="export-web" className="text-xl text-text-primary">
					Export for the web
				</h2>
				<p className="text-[15px] leading-normal text-text-primary/80 max-w-3xl">
					Makes a small JSON record of a signed copy: the composition strip, the
					statement, the ingredients with their public titles, and how the
					signed copy read back. A provenance page on your own site reads it to
					show where every piece came from, styled however your site looks. It
					holds file names, never paths. Publish the signed copy beside it: the
					record carries its SHA-256, so anyone can check the download.
				</p>
				<div className="flex flex-wrap items-end gap-3">
					<div className="w-96 max-w-full">
						<Select
							label="Signed copy"
							value={selected == null ? "" : String(selected)}
							onChange={(v) => setChosen(Number(v))}
							options={signed.map((s, i) => ({
								value: String(s.id),
								label: `v${s.version}${i === 0 ? " (newest)" : ""} · ${SIGNED_STATUS[s.status] ?? s.status}`,
							}))}
						/>
					</div>
					{selected != null && (
						<a
							href={outputs.publicExportUrl(projectId, selected)}
							download
							className={buttonClass("primary")}
						>
							Download the export
						</a>
					)}
					{chosenOne && (
						<span className="text-[13px] text-text-secondary pb-2.5">
							Signed {when(chosenOne.signedAt)}
						</span>
					)}
				</div>
			</section>
			{selected != null && (
				<Fold
					id="published"
					title="Where it's published"
					hint="Optional. Only if you put the film and its page online"
					open={
						!!(
							chosenOne?.publication?.fileUrl || chosenOne?.publication?.pageUrl
						)
					}
				>
					<Published
						key={selected}
						projectId={projectId}
						asset={asset}
						signatureId={selected}
					/>
				</Fold>
			)}
			<div>
				{e.isLoading && <Loading />}
				<Problem error={e.error} />
				{d && selected != null && (
					<Card className="space-y-3">
						<div className="flex flex-wrap items-center gap-2">
							<h3 className="text-base text-text-primary">
								What the record holds: {d.film.title}
							</h3>
							{d.film.durationSeconds != null && (
								<span className="text-xs text-text-secondary">
									{fmtClock(d.film.durationSeconds)}
								</span>
							)}
						</div>
						<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
							<dt className="text-text-secondary">Ingredients</dt>
							<dd className="text-text-primary">
								{d.ingredients.length}
								{untitled > 0 && (
									<span className="text-warning">
										{" "}
										· {untitled} without a public title (the page shows the file
										name)
									</span>
								)}
							</dd>
							<dt className="text-text-secondary">Timeline</dt>
							<dd className="text-text-primary">
								{d.composition.picture?.intervals.length ?? 0} picture and{" "}
								{d.composition.audio?.intervals.length ?? 0} sound sections
							</dd>
							<dt className="text-text-secondary">Statement</dt>
							<dd className="text-text-primary truncate">
								{d.statement.text ? (
									`${d.statement.text.slice(0, 90)}${d.statement.text.length > 90 ? "…" : ""}`
								) : (
									<span className="text-warning">empty</span>
								)}
							</dd>
							<dt className="text-text-secondary">Signed file</dt>
							<dd
								className="text-text-primary truncate"
								title={d.signedFile.sha256}
							>
								{d.signedFile.fileName} · {bytes(d.signedFile.bytes)} · SHA-256{" "}
								<span className="font-mono">
									{d.signedFile.sha256.slice(0, 12)}…
								</span>
							</dd>
							<dt className="text-text-secondary">The film</dt>
							<dd className="text-text-primary">
								{FILE_WORDS[d.file.status] ?? d.file.status}
							</dd>
							<dt className="text-text-secondary">The signer</dt>
							<dd className="text-text-primary">
								{d.signer.statusLabel}
								{d.signer.commonName ? `, ${d.signer.commonName}` : ""}
								{d.signer.timeStamp
									? `; time-stamped${d.signer.timeStamp.authority ? ` by ${d.signer.timeStamp.authority}` : ""}${d.signer.timeStamp.trusted === false ? " (not on the C2PA time-stamp list)" : ""}`
									: "; no time stamp"}
							</dd>
							<dt className="text-text-secondary">The creator</dt>
							<dd className="text-text-primary">
								{d.identity ? (
									`${d.identity.name || "unnamed"}, ${IDENTITY_WORDS[d.identity.status] ?? d.identity.status}`
								) : (
									<span className="text-text-secondary">
										no identity in the file (the page says nothing about one)
									</span>
								)}
							</dd>
							<dt className="text-text-secondary">Links</dt>
							<dd className="text-text-primary truncate">
								{d.signedFile.url || d.page.url ? (
									[
										d.signedFile.url && `signed file ${d.signedFile.url}`,
										d.page.url && `page ${d.page.url}`,
									]
										.filter(Boolean)
										.join(" · ")
								) : (
									<span className="text-text-secondary">
										none: say where v{d.signedFile.version ?? ""} is published
										above, and download the export again
									</span>
								)}
							</dd>
						</dl>
						{d.untracked.length > 0 && (
							<p className="text-xs text-warning">
								{d.untracked.length} clip{d.untracked.length === 1 ? "" : "s"}{" "}
								not tied to an asset. The page lists them by time only.
							</p>
						)}
						<details>
							<summary className="text-xs text-text-secondary cursor-pointer">
								Show the JSON
							</summary>
							<pre className="mt-2 text-[10px] leading-snug max-h-96 overflow-auto bg-app-bg rounded p-2">
								{JSON.stringify(d, null, 2)}
							</pre>
						</details>
					</Card>
				)}
			</div>
		</div>
	);
}

const FILE_WORDS: Record<string, string> = {
	matches: "matched its signature when signed",
	changed: "does not match its signature",
	unchecked: "content not checked",
};

const IDENTITY_WORDS: Record<string, string> = {
	trusted: "verified",
	unrecognised_issuer: "self-declared (no recognised issuer)",
	invalid: "did not validate",
};

/**
 * Where the selected signed copy is published (D56): the web address of the
 * signed file and of the page that shows it. The tracker records them and
 * never fetches them.
 */
function Published({
	projectId,
	asset,
	signatureId,
}: {
	projectId: string;
	asset: AssetRecord;
	signatureId: number;
}) {
	const qc = useQueryClient();
	const signing = asset.signatures.find((s) => s.id === signatureId);
	const saved = {
		fileUrl: signing?.publication?.fileUrl ?? "",
		pageUrl: signing?.publication?.pageUrl ?? "",
	};
	// Follows the saved addresses when another tab changes them (draft.ts).
	const { draft, setDraft, reset, changedUnderneath } = useDraft(saved);
	const { fileUrl, pageUrl } = draft;
	const setFileUrl = (v: string) => setDraft((d) => ({ ...d, fileUrl: v }));
	const setPageUrl = (v: string) => setDraft((d) => ({ ...d, pageUrl: v }));
	const save = useMutation({
		mutationFn: () =>
			outputs.setPublication(projectId, signatureId, {
				file_url: fileUrl,
				page_url: pageUrl,
			}),
		onSuccess: (answer) => {
			qc.setQueryData(assetKey(projectId, asset.id), answer.asset);
			// The export carries these addresses (format 2), so show it again.
			qc.invalidateQueries({
				queryKey: [...assetKey(projectId, asset.id), "export", signatureId],
			});
			reset({
				fileUrl: answer.publication?.fileUrl ?? "",
				pageUrl: answer.publication?.pageUrl ?? "",
			});
		},
	});
	const changed =
		fileUrl.trim() !== saved.fileUrl || pageUrl.trim() !== saved.pageUrl;
	return (
		<Card bare className="space-y-3">
			<p className="text-sm text-text-secondary">
				Lets the record point to the public copy of v{signing?.version}, so
				anyone holding the file can find its page.
			</p>
			<TextField
				label="Where is the signed file hosted?"
				value={fileUrl}
				onChange={setFileUrl}
				placeholder="https://"
				hint="The address people download the signed copy from."
			/>
			<TextField
				label="The page that shows it"
				value={pageUrl}
				onChange={setPageUrl}
				placeholder="https://"
				hint="The page with the public viewer: the link to put in a video's description."
			/>
			<p className="text-xs text-text-secondary">
				https addresses only. Leave one empty when it is not published there.
				The tracker records these and never opens them; earlier addresses stay
				in the history.
			</p>
			<div className="flex items-center gap-3">
				<Button
					onClick={() => save.mutate()}
					disabled={!changed || save.isPending}
				>
					{save.isPending ? "Saving…" : "Save"}
				</Button>
				{save.isSuccess && !changed && (
					<span className="text-xs text-text-secondary">Saved</span>
				)}
			</div>
			<ChangedUnderneath
				words={
					changedUnderneath.length
						? changedUnderneathWords("addresses")
						: undefined
				}
			/>
			<Problem error={save.error} />
		</Card>
	);
}
