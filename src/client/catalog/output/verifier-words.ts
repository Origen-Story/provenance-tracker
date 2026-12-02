// "What a verifier will see": the signed film in a few lines, from what the
// review knows (the statement, the signer, each source's choice, the cut's
// own metadata). Every line is worked out from those; none is a promise the
// data does not back. Pure, so it is tested without a page.

import type { FileCarries, SourceReveal } from "../api.ts";
import type { WithholdChoice } from "./withhold-choice.ts";

export interface VerifierLine {
	text: string;
	/** Something to look at before signing. */
	warn?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

export function verifierLines(input: {
	/** The signing certificate's name; null when none is set up here. */
	signerName: string | null;
	identityName: string | null;
	hasStatement: boolean;
	sources: number;
	reveals: SourceReveal[];
	choice: WithholdChoice;
	filesCarry: FileCarries[];
}): VerifierLine[] {
	const { reveals, choice } = input;
	const lines: VerifierLine[] = [];
	const by = `${input.identityName ? `, with the identity of ${input.identityName}` : ""}${input.hasStatement ? ", with your statement" : ""}`;
	lines.push(
		input.signerName
			? { text: `Signed by ${input.signerName}${by}` }
			: {
					text: `Nothing signs this project on this machine yet: set it up above${by ? ` (it will be signed${by})` : ""}`,
					warn: true,
				},
	);
	if (!input.hasStatement)
		lines.push({
			text: "No statement yet: write one on the Statement tab",
			warn: true,
		});
	lines.push({
		text:
			input.sources > 0
				? `Its origin, with each of its ${plural(input.sources, "source")} listed by name and source type`
				: "Its origin; the timeline gives it no sources yet",
	});
	const kept = reveals.filter((r) => !choice.leaveOut.has(r.assetId));
	const left = reveals.length - kept.length;
	const removed = kept.reduce(
		(n, r) => n + r.reveal.items.filter((i) => choice.redact.has(i.uri)).length,
		0,
	);
	if (kept.length > 0)
		lines.push({
			text: `The own Content Credentials of ${plural(kept.length, "source")}, followed back to their signers${removed ? `, with ${plural(removed, "item")} removed` : ""}`,
		});
	if (left > 0)
		lines.push({
			text: `${plural(left, "source")} with ${left === 1 ? "its" : "their"} own credentials left out: name and source type only`,
		});
	const unread = input.filesCarry.filter((f) => !f.read);
	const telling = input.filesCarry.filter((f) => f.details.length > 0);
	if (telling.length > 0)
		lines.push({
			text: `The ${telling.map((f) => (f.role === "cut" ? "cut" : "thumbnail")).join(" and the ")}'s own metadata, which names people, places, devices or folders: see "In full" below`,
			warn: true,
		});
	else if (unread.length > 0)
		lines.push({
			text: "The cut's and the thumbnail's own metadata, not read yet: read the files on the Media page",
			warn: true,
		});
	lines.push({
		text: "File names only from the tracker: never this machine's folder paths, its history or its settings",
	});
	return lines;
}
