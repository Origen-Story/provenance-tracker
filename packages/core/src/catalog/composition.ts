// What a finished edit is made of, as its newest timeline records it: the
// spectrum positions that play in it, which name its class and its origin.

import type { DatabaseSync } from "node:sqlite";
import {
	compositeClassFor,
	compositePosition,
	spectrumPosition,
} from "../origin-vocabulary.js";
import { positionsIn } from "../timeline/compose.js";

/**
 * The positions that play in the cut with these bytes, from its newest
 * timeline with a breakdown; null without one. Unknown counts as a position.
 */
export function compositionPositions(
	db: DatabaseSync,
	sha256: string,
): string[] | null {
	const row = db
		.prepare(
			"SELECT breakdown FROM timelines WHERE content_sha256 = ? AND breakdown IS NOT NULL ORDER BY id DESC LIMIT 1",
		)
		.get(sha256) as { breakdown: string } | undefined;
	if (!row) return null;
	try {
		const composition = (JSON.parse(row.breakdown) as { composition?: unknown })
			?.composition;
		return positionsIn(composition) as string[];
	} catch {
		return null;
	}
}

/**
 * The class a cut's newest timeline gives it: a composite of what is on
 * screen and heard (compositeClassFor). Null without a timeline, or when
 * nothing in it is known yet. A piece of unknown origin counts (D88): with
 * one, the cut is no longer all captures, as outputClassOf in
 * manifest/build.js reads it too.
 */
export function compositionClass(
	db: DatabaseSync,
	sha256: string,
): string | null {
	const positions = compositionPositions(db, sha256);
	if (!positions?.some((p) => p !== "unknown")) return null;
	return compositeClassFor(positions);
}

/** Whether a person chose this class from the list, rather than confirmed a proposal (D92). */
export function chosenByPerson(
	originClassSource: string | null | undefined,
): boolean {
	return originClassSource === "user";
}

/**
 * An asset's origin, its place on the spectrum. For a finished edit whose
 * class is the plain `composite` the tracker proposed, it comes from what is
 * in the cut (compositePosition, D88), since IPTC's term cannot say whether
 * generative AI is in it, and a person confirming the proposal keeps that
 * (D92). Only a `composite` a person chose from the list is IPTC's, Unknown.
 * Everything else takes its class's position.
 */
export function originOf(
	db: DatabaseSync,
	asset: {
		originClass: string;
		aiAssisted: boolean;
		isOutput: boolean;
		/** Who set the class: "user" when a person chose it (catalog/edits.ts editAsset). */
		originClassSource: string;
		sha256: string | null;
	},
): string {
	if (
		asset.isOutput &&
		!chosenByPerson(asset.originClassSource) &&
		asset.originClass === "composite" &&
		asset.sha256
	) {
		const positions = compositionPositions(db, asset.sha256);
		if (positions) return compositePosition(positions);
	}
	return spectrumPosition(asset.originClass, { aiAssisted: asset.aiAssisted });
}
