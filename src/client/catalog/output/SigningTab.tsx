// Signing a finished edit, as numbered steps: the thumbnail verifiers show,
// what of the sources' own credentials becomes public (D62), a summary of
// what a verifier will see, then signing a new copy (a job: the engine
// reads the film and each source). Above them, what signs this project on
// this machine; below, the signed copies so far.

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { fileUrl, outputs, projects, type AssetRecord } from "../api.ts";
import {
	engineLabel,
	IDENTITY_STATUS,
	SIGNATURE_SHOWS,
	signatureTone,
	signedStatus,
} from "../labels.ts";
import { jobsKey, useJobs } from "../media/Jobs.tsx";
import { whenShort } from "../recent-words.ts";
import {
	Button,
	Card,
	Checkbox,
	FoldMark,
	InfoPanel,
	Problem,
	Status,
	TextField,
	when,
} from "../ui.tsx";
import { ownCut, previewKey } from "./shared.tsx";
import Thumbnail from "./Thumbnail.tsx";
import { SourceChoices, WhatItCarries } from "./Reveals.tsx";
import { verifierLines, type VerifierLine } from "./verifier-words.ts";
import { signsAsLine } from "./signs-as.ts";
import { signAgainNote, signedCopyName } from "./sign-words.ts";
import {
	revealedAgain,
	startingChoice,
	unreviewed,
	type WithholdChoice,
} from "./withhold-choice.ts";

export const signingKey = (projectId: string) => [
	"catalog",
	projectId,
	"signing",
];

export function useSigning(projectId: string) {
	return useQuery({
		queryKey: signingKey(projectId),
		queryFn: () => outputs.signing(projectId),
	});
}

export default function SigningTab({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	return (
		<div className="space-y-4.5">
			<SignsAs projectId={projectId} />
			<StepPanel n={1} title="Pick the thumbnail">
				<Thumbnail projectId={projectId} asset={asset} />
			</StepPanel>
			<SignOutput projectId={projectId} asset={asset} />
			<SignedCopies projectId={projectId} asset={asset} />
		</div>
	);
}

/** A numbered step: its number, its title, and what is in it. */
function StepPanel({
	n,
	title,
	intro,
	flush,
	children,
}: {
	n: number;
	title: string;
	intro?: ReactNode;
	/** Rows that run to the panel's edges. */
	flush?: boolean;
	children: ReactNode;
}) {
	const headed = `step-${n}`;
	return (
		<section
			aria-labelledby={headed}
			className={`bg-card-bg border border-border rounded-xl space-y-4 ${flush ? "pt-6 pb-2" : "p-6"}`}
		>
			<div className={`space-y-2 ${flush ? "px-6" : ""}`}>
				<div className="flex items-center gap-3">
					<span
						aria-hidden="true"
						className="size-7.5 rounded-full bg-header text-white flex items-center justify-center text-sm font-bold shrink-0"
					>
						{n}
					</span>
					<h2 id={headed} className="text-xl text-text-primary">
						<span className="sr-only">Step {n}: </span>
						{title}
					</h2>
				</div>
				{intro && (
					<div className="text-sm text-text-secondary md:pl-10.5">{intro}</div>
				)}
			</div>
			{children}
		</section>
	);
}

/**
 * What signs this project here, in a line. It is set up in the project's
 * Settings, so the link goes there rather than repeating the form.
 */
export function SignsAs({ projectId }: { projectId: string }) {
	const { data: s } = useSigning(projectId);
	const { data: id } = useQuery({
		queryKey: PAIRS.identity.key(projectId),
		queryFn: () => outputs.identity(projectId),
	});
	if (!s) return null;
	const line = signsAsLine(s, id ?? null);
	const ready = line.ready;
	return (
		<InfoPanel className="px-4.5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			<span className="text-text-secondary">Signs as</span>
			<strong className="text-text-primary">
				{s.certificate?.commonName ?? "nothing set up yet"}
			</strong>
			<Status ok={ready}>{line.status}</Status>
			<span className="flex-1 basis-52 text-[13px] text-text-secondary">
				{line.text}
			</span>
			<Link
				to={`/catalog/${projectId}/settings#signing`}
				className="link text-sm font-semibold"
			>
				{s.configured ? "Change in Settings" : "Set it up in Settings"}
			</Link>
		</InfoPanel>
	);
}

/** Start signing, and follow it while it runs. Shared with a source asset's sidecar. */
export function useSignJob(projectId: string, assetId: number) {
	const qc = useQueryClient();
	const jobs = useJobs(projectId);
	const [jobId, setJobId] = useState<string | null>(null);
	const [startedAt, setStartedAt] = useState(0);
	const start = useMutation({
		mutationFn: (fields: Record<string, unknown>) =>
			outputs.sign(projectId, assetId, fields),
		onSuccess: (r) => {
			setJobId(r.job.id);
			setStartedAt(Date.now());
			qc.invalidateQueries({ queryKey: jobsKey(projectId) });
		},
	});
	const job = jobs.data?.jobs.find((j) => j.id === jobId) ?? null;
	const busy = jobs.data?.jobs.find((j) => j.state === "running") ?? null;
	// The server keeps its jobs in memory: if it restarted, a list fetched
	// after this job started no longer has it, and nothing will finish it.
	const interrupted =
		jobId !== null && job === null && jobs.dataUpdatedAt > startedAt;
	return { start, job, busy, interrupted };
}

/** What to say when a signing job vanished with a server restart. */
export function Interrupted() {
	return (
		<p className="text-sm text-warning">
			The signing was interrupted: the tracker's server restarted while it ran,
			so no signed copy was recorded. Sign again.
		</p>
	);
}

/** Steps 2 and 3, and between them what a verifier will see. */
function SignOutput({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const [timestamp, setTimestamp] = useState(true);
	const signing = useSigning(projectId);
	const preview = useQuery({
		queryKey: previewKey(projectId, asset.id),
		queryFn: () => outputs.preview(projectId, asset.id),
	});
	// What to keep out of the signed film (D62): starts from the last signing.
	const [choice, setChoice] = useState<WithholdChoice | null>(null);
	const p = preview.data;
	const reveals = p?.reveals ?? [];
	const last = p?.lastWithheld ?? null;
	const chosen = choice ?? startingChoice(reveals, last);
	const again = revealedAgain(chosen, last, reveals);
	const unread = unreviewed(chosen, reveals);
	const { start, job, busy, interrupted } = useSignJob(projectId, asset.id);
	const next =
		Math.max(
			0,
			...asset.signatures
				.filter((s) => s.kind === "output")
				.map((s) => s.version),
		) + 1;
	const copyName = signedCopyName(
		ownCut(asset)?.places.find((pl) => pl.live)?.path ??
			ownCut(asset)?.places[0]?.path ??
			null,
		next,
	);
	const blockers = [
		...(signing.data && signing.data.problem ? [signing.data.problem] : []),
		...(p?.blockers ?? []),
		...unread.map(
			(title) =>
				`${title} has Content Credentials that could not be read, so the review cannot show what they say. Leave its credentials out to sign.`,
		),
	];
	// What the signing said about the choices it carried from the last one.
	const said = (job?.result as { notes?: string[] } | null)?.notes ?? [];
	const running = job?.state === "running";
	const ingredients = p?.statement?.ingredients ?? [];
	const positions: Record<number, string> = {};
	(p?.ingredientAssetIds ?? []).forEach((id, i) => {
		if (ingredients[i]) positions[id] = ingredients[i].position;
	});
	const others = Math.max(0, ingredients.length - reveals.length);
	const lines = p
		? verifierLines({
				signerName: signing.data?.certificate?.commonName ?? null,
				identityName: p.identity?.name ?? null,
				hasStatement: !!p.statement?.text.trim(),
				sources: ingredients.length,
				reveals,
				choice: chosen,
				filesCarry: p.filesCarry,
			})
		: [];
	const fullOpen =
		!!p && p.filesCarry.some((f) => f.details.length > 0 || !f.read);

	return (
		<>
			<StepPanel
				n={2}
				title="Choose what becomes public"
				flush
				intro={
					reveals.length > 0 ? (
						<>
							{reveals.length === 1
								? "One source carries"
								: `${reveals.length} sources carry`}{" "}
							Content Credentials of {reveals.length === 1 ? "its" : "their"}{" "}
							own. For each, keep them in (verifiers can follow them back to who
							signed them) or leave them out (only the source's name and origin
							are shown). Some things can only be kept out by leaving that
							source's credentials out entirely.
						</>
					) : undefined
				}
			>
				<Problem error={preview.error} />
				{p && (
					<SourceChoices
						reveals={reveals}
						positions={positions}
						choice={chosen}
						onChange={setChoice}
						disabled={running}
					/>
				)}
				{(last?.notes ?? []).map((note) => (
					<p key={note} className="px-6 text-[13px] text-warning">
						{note}
					</p>
				))}
				{again.length > 0 && (
					<p className="px-6 text-[13px] text-warning">
						The last signed copy kept out {again.join("; ")}. This one would
						reveal {again.length === 1 ? "it" : "them"}.
					</p>
				)}
				{p && reveals.length > 0 && others > 0 && (
					<p className="px-6 pb-3 text-sm text-text-secondary">
						{others === 1
							? "1 other source has"
							: `${others} other sources have`}{" "}
						no credentials of {others === 1 ? "its" : "their"} own.{" "}
						{others === 1 ? "It is" : "They are"} listed by name and origin
						only.
					</p>
				)}
			</StepPanel>

			{p && <VerifierView lines={lines} />}

			{p?.statement && (
				<details
					className="group bg-card-bg border border-border rounded-xl"
					open={fullOpen}
				>
					<summary className="list-none cursor-pointer flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 rounded-xl hover:bg-card-hover">
						<span className="text-accent">
							<FoldMark />
						</span>
						<span className="font-display text-lg font-bold tracking-[-0.02em] text-text-primary">
							In full
						</span>
						<span className="text-[13px] text-text-secondary">
							Everything else the signed film will carry, name by name
						</span>
					</summary>
					<div className="border-t border-border p-5">
						<WhatItCarries
							statement={p.statement}
							identityName={p.identity?.name ?? null}
							signerName={signing.data?.certificate?.commonName ?? null}
							sourceSigners={p.sourceSigners}
							filesCarry={p.filesCarry}
							choice={chosen}
						/>
					</div>
				</details>
			)}

			<StepPanel n={3} title="Sign">
				<Checkbox
					label="Add a trusted time stamp"
					checked={timestamp}
					onChange={setTimestamp}
					hint="Proves when it was signed. Sends a hash of the credentials, not the film, to DigiCert's time-stamp server; leave it off to stay offline."
				/>
				{blockers.length > 0 && (
					<ul className="text-sm text-warning space-y-1 list-disc pl-5">
						{blockers.map((b) => (
							<li key={b}>{b}</li>
						))}
					</ul>
				)}
				<div className="flex flex-wrap items-center gap-3.5">
					<Button
						variant="primary"
						size="lg"
						onClick={() =>
							start.mutate({
								timestamp,
								withhold: {
									redact: [...chosen.redact],
									leave_out: [...chosen.leaveOut],
								},
							})
						}
						disabled={
							blockers.length > 0 || start.isPending || running || !!busy
						}
						why={
							blockers.length > 0
								? "Signing waits for what is listed above."
								: busy && !running
									? "Other work is running; sign once it ends."
									: undefined
						}
					>
						{running ? "Signing…" : "Sign"}
					</Button>
					<span className="text-[13px] text-text-secondary">
						Writes a new signed copy, <code>{copyName}</code>, next to the cut.
						The cut itself is never changed. {signAgainNote(next)}
					</span>
				</div>
				<Problem error={start.error} />
				{job?.state === "failed" && <Problem error={job.error} />}
				{interrupted && <Interrupted />}
				{job?.state === "done" && (
					<div role="status" className="space-y-1">
						<p className="text-sm font-semibold text-success">
							Signed. The new copy is listed below.
						</p>
						{said.map((note) => (
							<p key={note} className="text-[13px] text-text-secondary">
								{note}
							</p>
						))}
					</div>
				)}
			</StepPanel>
		</>
	);
}

function SignedCopies({
	projectId,
	asset,
}: {
	projectId: string;
	asset: AssetRecord;
}) {
	const summary = useQuery({
		queryKey: ["catalog", projectId, "summary"],
		queryFn: () => projects.summary(projectId),
	});
	const folders = new Map(
		(summary.data?.roots ?? []).map((r) => [r.name, r.folder]),
	);
	const signed = asset.signatures
		.filter((s) => s.kind === "output")
		.slice()
		.reverse();
	return (
		<section
			aria-labelledby="signed-copies"
			className="bg-card-bg border border-border rounded-xl p-6 space-y-3"
		>
			<h2 id="signed-copies" className="text-lg text-text-primary">
				Signed copies
			</h2>
			{signed.length > 0 && (
				<p className="text-[13px] text-text-secondary">
					Each signing writes a new copy, numbered v1, v2 and on. The number
					counts signings of this cut, not versions of the film.{" "}
					{SIGNATURE_SHOWS}
				</p>
			)}
			{signed.length === 0 ? (
				<p className="text-sm text-text-secondary">Not signed yet.</p>
			) : (
				<ul className="divide-y divide-border border border-border rounded-lg">
					{signed.map((s, i) => {
						const content = asset.contents.find(
							(c) => c.sha256 === s.signedSha256,
						);
						const place =
							content?.places.find((pl) => pl.live) ??
							content?.places[0] ??
							null;
						const folder = place ? folders.get(place.root) : null;
						const full = place && folder ? joinPath(folder, place.path) : null;
						return (
							<li key={s.id} className="px-4 py-3 space-y-1.5">
								<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
									<strong className="text-text-primary">v{s.version}</strong>
									{i === 0 && (
										<span className="text-xs font-semibold text-success">
											newest
										</span>
									)}
									<span className="font-mono text-[13px] text-text-primary wrap-anywhere">
										{place ? `${place.root} / ${place.path}` : "file not found"}
									</span>
									<Status tone={signatureTone(s.status)}>
										{signedStatus(s)}
									</Status>
									<span
										className="ml-auto text-[13px] text-text-secondary"
										title={when(s.signedAt)}
									>
										{whenShort(s.signedAt)}
									</span>
								</div>
								<p className="text-[13px] text-text-secondary">
									Signed by{" "}
									{s.signerName
										? `the certificate ${s.signerName}`
										: "a certificate with no name"}
									, with {engineLabel(s.engine, s.engineVersion)}
									{s.timestamped ? ", time-stamped" : ", no trusted time stamp"}
									{s.identity &&
										`, with the identity of ${s.identity.name} (${IDENTITY_STATUS[s.identity.status] ?? s.identity.status})`}
									{place &&
										!place.live &&
										". The file is not where it was last seen"}
								</p>
								<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
									{place?.live && (
										<a
											href={fileUrl(projectId, s.signedSha256)}
											// Its own name; a bare download attribute saves it as "file".
											download={place.path.split("/").pop()}
											className="link font-semibold"
										>
											Download the signed copy
										</a>
									)}
									<Link to="?tab=export" className="link font-semibold">
										Export it for the web
									</Link>
								</div>
								{full && (
									<p className="text-xs text-text-secondary wrap-anywhere">
										The status is the tracker's own reading of this copy, made
										with the C2PA library as it was signed. The file is at{" "}
										<span className="select-all font-mono">{full}</span>.
									</p>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}

/** A root's folder and a catalog path (always /), in the folder's own style. */
function joinPath(folder: string, rel: string) {
	const sep = folder.includes("\\") ? "\\" : "/";
	return `${folder.replace(/[\\/]+$/, "")}${sep}${rel.split("/").join(sep)}`;
}

/** The two key pairs a project has on this machine, and how each is spoken of. */
const PAIRS = {
	signing: {
		get: outputs.signing,
		set: outputs.setSigning,
		clear: outputs.clearSigning,
		key: signingKey,
		notSet: "not set up",
		certificateHint: "Its full path. A PEM file with the certificate chain.",
		forget:
			"Forget the certificate and key for this project on this machine? The files are not touched.",
		about: "",
	},
	identity: {
		get: outputs.identity,
		set: outputs.setIdentity,
		clear: outputs.clearIdentity,
		key: (projectId: string) => ["catalog", projectId, "identity"],
		notSet: "none: files are signed without one",
		certificateHint:
			"Its full path. A PEM file: an identity certificate issued to you, not the one that signs.",
		forget:
			"Forget your identity for this project on this machine? Files are then signed without it. The files are not touched.",
		about:
			'Says who the creator is in every file signed here (a CAWG identity), signed with its own certificate, apart from the certificate that signs. For trying it out: npm run cert:generate -- --name "Your Name" <folder> makes a test one.',
	},
} as const;

export function SigningSetUp({
	projectId,
	pair = "signing",
}: {
	projectId: string;
	/** Which pair: what signs (D41), or the creator's identity (D55). */
	pair?: keyof typeof PAIRS;
}) {
	const qc = useQueryClient();
	const words = PAIRS[pair];
	const status = useQuery({
		queryKey: words.key(projectId),
		queryFn: () => words.get(projectId),
	});
	const [certificate, setCertificate] = useState("");
	const [key, setKey] = useState("");
	const [editing, setEditing] = useState(false);
	const take = (s: Awaited<ReturnType<typeof outputs.signing>>) => {
		qc.setQueryData(words.key(projectId), s);
		qc.invalidateQueries({ queryKey: ["catalog", projectId, "asset"] });
		setEditing(false);
		setCertificate("");
		setKey("");
	};
	const save = useMutation({
		mutationFn: () => words.set(projectId, certificate.trim(), key.trim()),
		onSuccess: take,
	});
	const forget = useMutation({
		mutationFn: () => words.clear(projectId),
		onSuccess: take,
	});
	const s = status.data;
	const c = s?.certificate;
	return (
		<Card className="space-y-3">
			<Problem error={status.error} />
			{s && (
				<div className="space-y-1 text-sm">
					<div className="flex items-center gap-2">
						<Status ok={s.configured && !s.problem}>
							{!s.configured
								? words.notSet
								: s.problem
									? "needs attention"
									: "ready"}
						</Status>
						{s.problem && (
							<span className="text-warning text-xs">{s.problem}</span>
						)}
					</div>
					{c && (
						<p className="text-xs text-text-secondary">
							Certificate for{" "}
							<span className="text-text-primary">{c.commonName}</span>, issued
							by {c.issuer}, valid until {c.validTo.slice(0, 10)}. Fingerprint{" "}
							<span className="font-mono">{c.fingerprint.slice(0, 16)}…</span>
						</p>
					)}
					{words.about && (
						<p className="text-xs text-text-secondary">{words.about}</p>
					)}
					<p className="text-xs text-text-secondary">
						Kept in this machine's settings, never in the project: a copy of the
						project elsewhere is set up there. The files' paths are not shown
						again.
					</p>
				</div>
			)}
			{editing || (s && !s.configured && pair === "signing") ? (
				<form
					className="space-y-3"
					onSubmit={(e) => {
						e.preventDefault();
						if (certificate.trim() && key.trim()) save.mutate();
					}}
				>
					<div className="grid md:grid-cols-2 gap-3">
						<TextField
							label="Certificate file"
							value={certificate}
							onChange={setCertificate}
							placeholder="C:\Certificates\signer.pem"
							hint={words.certificateHint}
						/>
						<TextField
							label="Private key file"
							value={key}
							onChange={setKey}
							placeholder="C:\Certificates\signer.key"
							hint="Its full path. Read only when signing; never sent back."
						/>
					</div>
					<div className="flex gap-2">
						<Button
							type="submit"
							disabled={!certificate.trim() || !key.trim() || save.isPending}
						>
							{save.isPending ? "Checking…" : "Use these files"}
						</Button>
						{editing && (
							<Button quiet onClick={() => setEditing(false)}>
								Cancel
							</Button>
						)}
					</div>
					<Problem error={save.error} />
				</form>
			) : s && !s.configured ? (
				// Only the identity gets here unset: it is optional.
				<Button quiet onClick={() => setEditing(true)}>
					Set up your identity…
				</Button>
			) : (
				s?.configured && (
					<div className="flex gap-2">
						<Button quiet onClick={() => setEditing(true)}>
							Use other files
						</Button>
						<Button
							quiet
							disabled={forget.isPending}
							onClick={() => {
								if (confirm(words.forget)) forget.mutate();
							}}
						>
							Forget them here
						</Button>
					</div>
				)
			)}
			<Problem error={forget.error} />
		</Card>
	);
}

/**
 * "What a verifier will see", on the dark box: a line to look at before
 * signing is gold, with a warning mark and words for a screen reader.
 */
export function VerifierView({ lines }: { lines: VerifierLine[] }) {
	return (
		<section
			aria-labelledby="verifiers"
			className="bg-header text-white rounded-xl p-6 space-y-3"
		>
			<h2 id="verifiers" className="text-lg">
				What a verifier will see
			</h2>
			{lines.some((l) => l.warn) && (
				<p className="text-[13px] text-[#ffd27a]">
					Lines in gold need a look before you sign.
				</p>
			)}
			<ul className="space-y-1.5 text-sm leading-normal text-[#e3e6eb]">
				{lines.map((l) => (
					<li
						key={l.text}
						className={`flex gap-2.5 ${l.warn ? "text-[#ffd27a]" : ""}`}
					>
						{l.warn ? (
							<WarnMark />
						) : (
							<span
								aria-hidden="true"
								className="mt-[0.55em] mx-[4px] size-1.5 rounded-full bg-current shrink-0"
							/>
						)}
						<span>
							{l.warn && <span className="sr-only">Needs a look: </span>}
							{l.text}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}

/** The mark beside a line a verifier would show as a warning. */
function WarnMark() {
	return (
		<svg
			width="14"
			height="14"
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinejoin="round"
			aria-hidden="true"
			className="mt-[0.2em] shrink-0"
		>
			<path d="M8 1.8L15 14H1z" />
			<path d="M8 6.2v3.6M8 11.6v.4" strokeLinecap="round" />
		</svg>
	);
}
