// Review before signing (Phase 8 step 4, D62; D64): what the signed film
// will reveal, and the choice to keep some of it out. Three things go into
// it, and each is shown in full:
//
// - what sources carry in their own credentials (SourceChoices, step 2 of
//   the Signing tab). This can be kept out: a source's credentials are kept
//   in or left out entirely, and inside one kept in, an assertion can be
//   redacted (the file then says something was removed, and why);
// - what the tracker writes itself (names, notes, the statement), changed at
//   its source (WhatItCarries);
// - what the cut and the thumbnail carry in their own metadata, outside any
//   credentials, changed where the file is made (WhatItCarries).
//
// The public record shows what is in the file, so this one review covers
// both (decision 7). Choices start from the last signing of this edit
// (withhold-choice.ts).

import type { ReactNode } from "react";
import type { BuiltStatement, FileCarries, SourceReveal } from "../api.ts";
import { positionLabel } from "../labels.ts";
import { dotStyle, pillStyle } from "../../components/origin/originClasses.js";
import { FoldMark } from "../ui.tsx";
import type { WithholdChoice } from "./withhold-choice.ts";

const KIND_WORDS: Record<string, string> = {
	identity: "Identity",
	metadata: "Metadata",
	author: "Author",
	location: "Location",
	device: "Device",
	generation: "Generation details",
	names: "File names",
	other: "Other",
};

const DETAIL_WORDS: Record<string, string> = {
	path: "A folder or file path",
	location: "A location",
	person: "A person or owner",
	device: "A device or program",
	text: "Text",
};

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

/** A spectrum position as a small chip. */
export function PositionChip({ position }: { position: string }) {
	return (
		<span
			className="inline-flex items-center gap-1.5 h-6 px-2 rounded-full border text-xs font-semibold self-start"
			style={pillStyle(position)}
		>
			<span className="size-2 rounded-full" style={dotStyle(position)} />
			{positionLabel(position)}
		</span>
	);
}

/** Who signed which sources, kept to the sources whose credentials go in. */
export type SourceSigner = {
	assetId: number;
	title: string;
	signer: string;
	verified: boolean;
};

/**
 * Step 2: each source that carries credentials of its own, what they say,
 * and whether they go into the signed film.
 */
export function SourceChoices({
	reveals,
	positions,
	choice,
	onChange,
	disabled,
}: {
	reveals: SourceReveal[];
	/** Each source's spectrum position, by asset id, where the statement has it. */
	positions: Record<number, string>;
	choice: WithholdChoice;
	onChange: (next: WithholdChoice) => void;
	disabled?: boolean;
}) {
	const toggleRedact = (uri: string, on: boolean) => {
		const redact = new Set(choice.redact);
		if (on) redact.add(uri);
		else redact.delete(uri);
		onChange({ ...choice, redact });
	};
	const setLeaveOut = (id: number, on: boolean) => {
		const leaveOut = new Set(choice.leaveOut);
		if (on) leaveOut.add(id);
		else leaveOut.delete(id);
		onChange({ ...choice, leaveOut });
	};
	if (reveals.length === 0)
		return (
			<p className="px-6 text-sm text-text-secondary">
				No source of this edit carries credentials of its own.
			</p>
		);
	return (
		<div role="table" aria-label="Sources with their own credentials">
			<div
				role="row"
				className="hidden md:grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_220px] gap-4 px-6 py-2 border-y border-border"
			>
				{["Source", "What its credentials reveal", "In the signed copy"].map(
					(h) => (
						<span
							key={h}
							role="columnheader"
							className="text-xs font-semibold uppercase tracking-[0.06em] text-text-secondary"
						>
							{h}
						</span>
					),
				)}
			</div>
			{reveals.map((r) => {
				const out = choice.leaveOut.has(r.assetId);
				const redacted = r.reveal.items.filter((i) =>
					choice.redact.has(i.uri),
				).length;
				const position = positions[r.assetId];
				return (
					<div
						key={r.assetId}
						role="row"
						className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_220px] gap-x-4 gap-y-2 px-6 py-3.5 border-b border-border items-start"
					>
						<span role="cell" className="flex flex-col gap-1.5 min-w-0">
							<span className="text-sm font-semibold text-text-primary break-words">
								{r.title}
								{r.parent ? " (the cut itself)" : ""}
							</span>
							{position && <PositionChip position={position} />}
						</span>
						<span role="cell" className="text-sm text-text-primary/85 min-w-0">
							{r.reveal.unreadable ? (
								<span className="text-warning">
									Its Content Credentials could not be read (
									{r.reveal.unreadable}), so what they say cannot be shown here.
									They can only be left out.
								</span>
							) : (
								<>
									{plural(r.reveal.manifests, "manifest")},{" "}
									{r.reveal.manifests === 1
										? "whose signature names"
										: "whose signatures name"}{" "}
									{r.reveal.signers.join(", ") || "no one"}
									{r.reveal.generators.length > 0 &&
										` · made with ${r.reveal.generators.join(", ")}`}
									{r.reveal.otherAssertions > 0 &&
										` · ${r.reveal.otherAssertions} more that only bind or picture the file (hashes, thumbnails, time stamps, plain edit steps)`}
								</>
							)}
							{r.reveal.items.length === 0 && !r.reveal.unreadable && (
								<span className="block text-[13px] text-text-secondary mt-1">
									They say nothing else.
								</span>
							)}
							{r.reveal.items.length > 0 && (
								<details className="group mt-2" open={redacted > 0}>
									<summary className="list-none cursor-pointer inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:text-accent-hover">
										<FoldMark />
										What they say, item by item ({r.reveal.items.length})
										{redacted > 0 && ` · ${redacted} kept out`}
									</summary>
									<p className="mt-2 text-[13px] text-text-secondary">
										Tick an item to remove it: the film then records that
										something was removed, and why.
									</p>
									<ul className="mt-2 space-y-1.5">
										{r.reveal.items.map((i) => (
											<li key={i.uri} className="text-sm">
												<label
													className={`flex items-start gap-2 ${i.redactable && !out && !disabled ? "cursor-pointer" : ""}`}
												>
													<input
														type="checkbox"
														className="mt-1 size-4 accent-accent"
														disabled={!i.redactable || out || disabled}
														checked={out || choice.redact.has(i.uri)}
														onChange={(e) =>
															toggleRedact(i.uri, e.target.checked)
														}
													/>
													<span>
														<span className="text-text-primary">
															{KIND_WORDS[i.kind] ?? i.kind}: {i.what}
														</span>
														{i.values.length > 0 && (
															<span className="block text-xs text-text-secondary break-all">
																{i.values.join(" · ")}
															</span>
														)}
														{!i.redactable && (
															<span className="block text-xs text-warning">
																Cannot be removed on its own: leave this
																source's credentials out to keep it out.
															</span>
														)}
													</span>
												</label>
											</li>
										))}
									</ul>
								</details>
							)}
						</span>
						<span role="cell">
							<KeepOrLeave
								name={r.title}
								out={out}
								disabled={disabled}
								onChange={(v) => setLeaveOut(r.assetId, v)}
							/>
							{out && (
								<span className="block mt-1.5 text-[13px] text-text-secondary">
									Only its name and source type are shown; readers can no longer
									check where it came from.
								</span>
							)}
						</span>
					</div>
				);
			})}
		</div>
	);
}

/** Two buttons, one pressed: the source's credentials kept in, or left out. */
function KeepOrLeave({
	name,
	out,
	disabled,
	onChange,
}: {
	name: string;
	out: boolean;
	disabled?: boolean;
	onChange: (out: boolean) => void;
}) {
	const look = (on: boolean) =>
		`flex-1 h-8.5 rounded-md text-[13px] font-semibold ${on ? "bg-card-bg text-text-primary shadow-[0_1px_3px_rgba(20,22,27,0.18)]" : "text-text-primary/75 hover:text-text-primary"} ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`;
	return (
		<span
			role="group"
			aria-label={`Credentials of ${name}`}
			className="flex gap-0.5 p-[3px] bg-info-bg rounded-[9px]"
		>
			<button
				type="button"
				aria-pressed={!out}
				disabled={disabled}
				className={look(!out)}
				onClick={() => onChange(false)}
			>
				Keep in
			</button>
			<button
				type="button"
				aria-pressed={out}
				disabled={disabled}
				className={look(out)}
				onClick={() => onChange(true)}
			>
				Leave out
			</button>
		</span>
	);
}

/** A count that opens into the whole list: nothing is only counted. */
function Listed({ summary, items }: { summary: string; items: ReactNode[] }) {
	if (items.length === 0) return null;
	return (
		<li>
			<details>
				<summary className="cursor-pointer">{summary}</summary>
				<ul className="mt-1 mb-1 space-y-0.5 list-[circle] pl-5 text-xs text-text-secondary break-all">
					{items.map((item, i) => (
						<li key={i}>{item}</li>
					))}
				</ul>
			</details>
		</li>
	);
}

/**
 * Everything else the signed film carries, in full: what the tracker writes
 * into it, and what the cut and the thumbnail carry in their own metadata.
 */
export function WhatItCarries({
	statement,
	identityName,
	signerName,
	sourceSigners,
	filesCarry,
	choice,
}: {
	statement: BuiltStatement | null;
	identityName: string | null;
	signerName: string | null;
	/** Who signed each source that names a signer, whatever the choice. */
	sourceSigners: SourceSigner[];
	filesCarry: FileCarries[];
	choice: WithholdChoice;
}) {
	const ingredients = statement?.ingredients ?? [];
	const notes = ingredients.filter((i) => i.note.trim());
	const titled = ingredients.filter((i) => i.publicTitle.trim());
	const clips = [
		...new Set(
			(statement?.unresolved ?? []).map((u) => u.clip.trim()).filter(Boolean),
		),
	];
	// A source whose credentials are left out is not named by its signer.
	const named = sourceSigners.filter((s) => !choice.leaveOut.has(s.assetId));
	// "Who signed" only when every one of those signatures verified (D67).
	const allVerified = named.every((s) => s.verified);
	return (
		<div className="space-y-5">
			<div className="space-y-1.5">
				<h3 className="text-base text-text-primary">
					What the tracker writes into the signed film
				</h3>
				<p className="text-[13px] text-text-secondary">
					Readable by anyone who has the signed film, and shown on its public
					page. Change these where they come from: the statement, the timeline,
					or a source's file name, public title and note on its page.
				</p>
				<ul className="text-sm text-text-primary space-y-0.5 list-disc pl-5">
					<li>
						The statement, by{" "}
						{[statement?.author, statement?.organization]
							.filter(Boolean)
							.join(", ") || "no author given"}
					</li>
					{statement?.output.title && (
						<li>
							The film's file name: {statement.output.title}
							{statement.output.publicTitle &&
								`, and its public title: ${statement.output.publicTitle}`}
						</li>
					)}
					{statement?.output.sequence && (
						<li>The sequence's name: {statement.output.sequence}</li>
					)}
					<Listed
						summary={plural(ingredients.length, "source file name")}
						items={ingredients.map((i) => i.title)}
					/>
					<Listed
						summary={plural(titled.length, "public title")}
						items={titled.map((i) => `${i.title}: ${i.publicTitle}`)}
					/>
					<Listed
						summary={`${plural(notes.length, "note")} on sources`}
						items={notes.map((i) => `${i.title}: ${i.note}`)}
					/>
					<Listed
						summary={`${plural(clips.length, "clip name")} the timeline has no tracked file for`}
						items={clips}
					/>
					<Listed
						summary={
							allVerified
								? `Who signed ${plural(named.length, "source")}, as its own credentials say`
								: `Who the credentials of ${plural(named.length, "source")} name as signer`
						}
						items={named.map((s) =>
							s.verified
								? `${s.title}: ${s.signer}`
								: `${s.title}: ${s.signer} (that signature could not be verified)`,
						)}
					/>
					{identityName && <li>Your identity: {identityName}</li>}
					{signerName && <li>The signing certificate's name: {signerName}</li>}
				</ul>
			</div>

			{filesCarry.length > 0 && (
				<div className="space-y-1.5">
					<h3 className="text-base text-text-primary">
						What the cut and the thumbnail carry in their own metadata
					</h3>
					<p className="text-[13px] text-text-secondary">
						The signed copy is the cut's own bytes with credentials added, and
						the thumbnail is embedded as it is, so whatever their metadata says
						is published with the film. The tracker never changes a file: to
						remove any of this, change the export settings where the file is
						made, and export again.
					</p>
					{filesCarry.map((f) => (
						<div key={`${f.role}-${f.assetId}`} className="text-sm">
							<p className="text-text-primary">
								{f.title} ({f.role === "cut" ? "the cut" : "the thumbnail"})
							</p>
							{!f.read ? (
								<p className="text-xs text-warning">
									Not read yet, so nothing can be shown. Read the project's
									files on the Media page.
								</p>
							) : f.details.length === 0 ? (
								<p className="text-xs text-text-secondary">
									Nothing found that names a person, a place, a device or a
									folder.
								</p>
							) : (
								<ul className="space-y-0.5 list-disc pl-5 text-xs text-text-secondary break-all">
									{f.details.map((d) => (
										<li key={`${d.tag}-${d.value}`}>
											<span className="text-text-primary">
												{DETAIL_WORDS[d.kind] ?? d.kind}
											</span>{" "}
											({d.tag}): {d.value}
										</li>
									))}
									{f.more > 0 && <li>and {f.more} more</li>}
								</ul>
							)}
							{f.read && f.other && f.other.length > 0 && (
								<details className="mt-1 text-xs text-text-secondary">
									<summary className="cursor-pointer hover:text-text-primary">
										Show every other tag ({f.other.length})
									</summary>
									<ul className="mt-1 space-y-0.5 list-disc pl-5 break-all">
										{f.other.map((d) => (
											<li key={`${d.tag}-${d.value}`}>
												<span className="text-text-primary">{d.tag}</span>:{" "}
												{d.value}
											</li>
										))}
									</ul>
								</details>
							)}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
