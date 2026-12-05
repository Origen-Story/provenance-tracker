// The short form of a C2PA manifest that the classifier and the old app read
// (the app's c2paJson): title, format, claim generator, assertions,
// ingredients and who signed it, from a manifest store's active manifest.
// One implementation, used by the app's extraction and by classify.
//
// An ingredient that brought its own credentials into the file names them
// by label (`active_manifest`, `manifest` in older readings), and the store
// holds them beside the active manifest. Its summary is nested in the
// ingredient's, so the classifier can read what a placed piece declares
// (D98). Only a manifest the store holds is followed: a label the store does
// not have gives nothing.

import { interpretReport } from "../manifest/verify.js";
import { activeManifestOf } from "./c2patool-read.ts";
import type { Observation } from "./observation.ts";

export interface C2paSummary {
	title: string | null;
	format: string | null;
	claimGenerator: string | null;
	assertions: Array<{ label: unknown; data: unknown }>;
	ingredients: Array<{
		title: unknown;
		format: unknown;
		relationship: unknown;
		/** The ingredient's own credentials, when the store holds them. */
		manifest?: C2paSummary;
	}>;
	signatureInfo: {
		issuer: string | null;
		commonName: string | null;
		time: string | null;
		alg: string | null;
	} | null;
	validation?: {
		state: string | null;
		failures: unknown[];
		statuses: unknown[];
		/**
		 * What the reading's codes come to (manifest/verify.js): "valid" (the
		 * reader said the signer is on its trust list), "unrecognised_issuer",
		 * "hash_mismatch" or "invalid". The classifier names a signer only from
		 * a claim that verified, and a device only from a trusted one (D67).
		 */
		verdict?: string;
	};
}

type Manifest = {
	title?: string;
	format?: string;
	claim_generator?: string;
	claim_generator_info?: Array<{ name?: string }>;
	assertions?: Array<{ label?: unknown; data?: unknown }>;
	ingredients?: Array<{
		title?: unknown;
		format?: unknown;
		relationship?: unknown;
		active_manifest?: unknown;
		manifest?: unknown;
	}>;
	signature_info?: {
		issuer?: string;
		common_name?: string;
		time?: string;
		alg?: string;
	};
};

/**
 * How deep ingredients' own manifests are followed: a piece placed into a
 * piece placed into the file is two. Real files go one deep; the limit keeps
 * a hostile store from making the walk long.
 */
export const INGREDIENT_DEPTH = 4;

/** The label an ingredient names its own manifest by, if it names one. */
function ingredientLabel(i: {
	active_manifest?: unknown;
	manifest?: unknown;
}): string | null {
	const label = i.active_manifest ?? i.manifest;
	return typeof label === "string" && label ? label : null;
}

/**
 * The summary of one manifest (a store's active manifest). Given the store
 * it came from, each ingredient whose own manifest the store holds carries
 * that manifest's summary, to INGREDIENT_DEPTH; a manifest is never nested
 * inside itself, and one named by several ingredients is summarized once.
 */
export function c2paSummary(
	manifest: Record<string, unknown>,
	store?: unknown,
): C2paSummary {
	const manifests =
		store && typeof store === "object"
			? (store as { manifests?: unknown }).manifests
			: undefined;
	const held =
		manifests && typeof manifests === "object"
			? (manifests as Record<string, unknown>)
			: null;
	const done = new Map<string, C2paSummary>();
	const open = new Set<string>();
	const summarize = (m: Record<string, unknown>, depth: number): C2paSummary =>
		summaryOf(m, (label): C2paSummary | null => {
			if (!held || depth >= INGREDIENT_DEPTH || open.has(label)) return null;
			const cached = done.get(label);
			if (cached) return cached;
			const own = Object.hasOwn(held, label) ? held[label] : null;
			if (!own || typeof own !== "object") return null;
			open.add(label);
			const s: C2paSummary = summarize(
				own as Record<string, unknown>,
				depth + 1,
			);
			open.delete(label);
			done.set(label, s);
			return s;
		});
	// The active manifest is on the path too: an ingredient cannot nest it.
	const activeLabel =
		store && typeof store === "object"
			? (store as { active_manifest?: unknown }).active_manifest
			: undefined;
	if (typeof activeLabel === "string") open.add(activeLabel);
	return summarize(manifest, 0);
}

function summaryOf(
	manifest: Record<string, unknown>,
	nested: (label: string) => C2paSummary | null,
): C2paSummary {
	const active = manifest as Manifest;
	return {
		title: active.title || null,
		format: active.format || null,
		claimGenerator:
			active.claim_generator || active.claim_generator_info?.[0]?.name || null,
		assertions: (active.assertions ?? []).map((a) => ({
			label: a.label,
			data: a.data,
		})),
		ingredients: (Array.isArray(active.ingredients)
			? active.ingredients
			: []
		).map((i) => {
			const label = i && typeof i === "object" ? ingredientLabel(i) : null;
			const own = label ? nested(label) : null;
			return {
				title: i?.title,
				format: i?.format,
				relationship: i?.relationship,
				...(own ? { manifest: own } : {}),
			};
		}),
		signatureInfo: active.signature_info
			? {
					issuer: active.signature_info.issuer || null,
					commonName: active.signature_info.common_name || null,
					time: active.signature_info.time || null,
					alg: active.signature_info.alg || null,
				}
			: null,
	};
}

/**
 * What a C2PA reading says, as the classifier takes it: the summary of a
 * manifest that was read (with its validation); a read error when a manifest
 * was there but could not be read, so the sign that credentials exist is not
 * lost; null when the file has none or nothing could look.
 */
export function c2paSummaryOf(
	observation: Pick<
		Observation,
		"status" | "data" | "error" | "validation"
	> | null,
):
	| (
			| C2paSummary
			| {
					_readError: true;
					_reason: string | null;
					validationStatus: unknown[];
			  }
	  )
	| null {
	if (!observation) return null;
	if (observation.status === "ok") {
		const active = activeManifestOf(observation.data);
		if (!active) return null;
		return {
			...c2paSummary(active, observation.data),
			validation: {
				state: observation.validation?.state ?? null,
				failures: observation.validation?.failures ?? [],
				statuses: observation.validation?.statuses ?? [],
				verdict: (
					interpretReport(observation.data as object) as { status: string }
				).status,
			},
		};
	}
	if (observation.status === "unreadable")
		return {
			_readError: true,
			_reason: observation.error ?? null,
			validationStatus: observation.validation?.statuses ?? [],
		};
	return null;
}
