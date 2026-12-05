// A composite takes what its pieces' own credentials declare (D98). The
// stores here are shaped like the C2PA library's reading of a real photo: an
// editor opened a JPEG, ran a plug-in's upscale on it, and placed the
// plug-in's result back in as two layers; the plug-in signed its result
// itself, declaring a generative edit. Titles and names are neutral.

import { describe, expect, it } from "vitest";
import { c2paSummaryOf } from "../../src/extraction/c2pa-summary.ts";
import {
	classClaimedByFile,
	proposeOriginClass,
} from "../../src/origin/classify.js";
import { spectrumPosition } from "../../src/origin-vocabulary.js";

const IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/";
const EDIT = "urn:c2pa:00000000-0000-0000-0000-000000000001";
const PIECE = "urn:c2pa:00000000-0000-0000-0000-000000000002";

type Ingredient = {
	title?: string;
	format?: string;
	relationship?: string;
	active_manifest?: string;
	manifest?: string;
};

const actions = (...list: Array<Record<string, unknown>>) => [
	{ label: "c2pa.actions.v2", data: { actions: list } },
];

/** A manifest as the library returns it inside a store. */
function manifest(opts: {
	generator: string;
	actions: Array<Record<string, unknown>>;
	ingredients?: Ingredient[];
}) {
	return {
		claim_generator_info: [{ name: opts.generator, version: "1.0.0" }],
		title: "image.jpg",
		format: "image/jpeg",
		assertions: actions(...opts.actions),
		ingredients: opts.ingredients ?? [],
		signature_info: {
			issuer: `${opts.generator} Ltd`,
			common_name: opts.generator,
		},
	};
}

/** The editor's manifest: opened the photo, edited it, placed two layers. */
function editor(
	layers: Ingredient[],
	extra: Array<Record<string, unknown>> = [],
) {
	return manifest({
		generator: "Example Photo Editor",
		actions: [
			{ action: "c2pa.opened" },
			{
				action: "c2pa.edited",
				parameters: { "com.example.tool": "upscale_image" },
			},
			...extra,
			...layers.map(() => ({ action: "c2pa.placed" })),
		],
		ingredients: [
			{ title: "photo.jpg", format: "image/jpeg", relationship: "parentOf" },
			...layers,
		],
	});
}

const layer = (label?: string): Ingredient => ({
	title: "Untitled Image",
	format: "image/png",
	relationship: "componentOf",
	...(label ? { active_manifest: label } : {}),
});

/** A plug-in's own manifest for its result: opened a layer, then one declared step. */
const plugin = (sourceType?: string) =>
	manifest({
		generator: "Example Upscaler",
		actions: [
			{ action: "c2pa.opened" },
			{
				action: "c2pa.edited",
				...(sourceType ? { digitalSourceType: `${IPTC}${sourceType}` } : {}),
			},
		],
		ingredients: [
			{ title: "layer.png", format: "image/png", relationship: "parentOf" },
		],
	});

/** A store and the summary the classifier reads from it. */
function reading(manifests: Record<string, unknown>, active = EDIT) {
	const store = {
		active_manifest: active,
		manifests,
		validation_results: {
			activeManifest: {
				success: [{ code: "claimSignature.validated" }],
				failure: [{ code: "signingCredential.untrusted" }],
			},
		},
	};
	return c2paSummaryOf({
		status: "ok",
		data: store,
		error: null,
		validation: null,
	} as Parameters<typeof c2paSummaryOf>[0]);
}

const propose = (c2paSummary: unknown) =>
	proposeOriginClass({ table: undefined, c2paSummary } as Parameters<
		typeof proposeOriginClass
	>[0]);

describe("a composite's pieces (D98)", () => {
	it("a generative upscale placed back into its photo makes the file edited with generative AI, Hybrid", () => {
		const summary = reading({
			[EDIT]: editor([layer(PIECE), layer(PIECE)]),
			[PIECE]: plugin("compositeWithTrainedAlgorithmicMedia"),
		});
		// The piece's own credentials are carried in the summary.
		expect(summary).toMatchObject({
			ingredients: [
				{ relationship: "parentOf" },
				{ manifest: { claimGenerator: "Example Upscaler" } },
				{ manifest: { claimGenerator: "Example Upscaler" } },
			],
		});
		expect(
			(summary as { ingredients: Array<{ manifest?: unknown }> })
				.ingredients[0],
		).not.toHaveProperty("manifest");
		const p = propose(summary);
		expect(p).toMatchObject({
			originClass: "compositeWithTrainedAlgorithmicMedia",
			source: "c2pa_ingredient_declared",
			signedBy: "tool",
			signerName: "Example Photo Editor",
		});
		expect(spectrumPosition(p.originClass)).toBe("hybrid");
		// What the file's credentials say, as a signed statement reports it.
		expect(classClaimedByFile(summary)).toEqual({
			credentials: "present",
			originClass: "compositeWithTrainedAlgorithmicMedia",
		});
	});

	it("pieces that declare nothing leave it a composite, Unknown, as before", () => {
		for (const summary of [
			// No credentials of their own.
			reading({ [EDIT]: editor([layer(), layer()]) }),
			// Credentials that declare no source type.
			reading({ [EDIT]: editor([layer(PIECE)]), [PIECE]: plugin() }),
			// A label the store does not hold gives nothing.
			reading({ [EDIT]: editor([layer(PIECE)]) }),
		]) {
			const p = propose(summary);
			expect(p).toMatchObject({
				originClass: "composite",
				source: "c2pa_ingredients",
			});
			expect(spectrumPosition(p.originClass)).toBe("unknown");
		}
	});

	it("a piece made by generative AI makes it a composite with AI", () => {
		const generated = manifest({
			generator: "Example Model",
			actions: [
				{
					action: "c2pa.created",
					digitalSourceType: `${IPTC}trainedAlgorithmicMedia`,
				},
			],
		});
		expect(
			propose(reading({ [EDIT]: editor([layer(PIECE)]), [PIECE]: generated })),
		).toMatchObject({
			originClass: "compositeSynthetic",
			source: "c2pa_ingredient_declared",
		});
		// A blank canvas a model filled is AI-generated, not a generative edit.
		const filledCanvas = manifest({
			generator: "Example Model",
			actions: [
				{
					action: "c2pa.created",
					digitalSourceType: "http://c2pa.org/digitalsourcetype/empty",
				},
				{
					action: "c2pa.edited",
					digitalSourceType: `${IPTC}compositeWithTrainedAlgorithmicMedia`,
				},
			],
		});
		const other = "urn:c2pa:00000000-0000-0000-0000-000000000003";
		expect(
			propose(
				reading({
					[EDIT]: editor([layer(PIECE), layer(other)]),
					[PIECE]: plugin("compositeWithTrainedAlgorithmicMedia"),
					[other]: filledCanvas,
				}),
			),
		).toMatchObject({ originClass: "compositeSynthetic" });
	});

	it("pieces that declare only capture or enhancement leave it a composite", () => {
		const other = "urn:c2pa:00000000-0000-0000-0000-000000000003";
		const capture = manifest({
			generator: "Example Camera",
			actions: [
				{
					action: "c2pa.created",
					digitalSourceType: `${IPTC}digitalCapture`,
				},
			],
		});
		expect(
			propose(
				reading({
					[EDIT]: editor([layer(PIECE), layer(other)]),
					[PIECE]: plugin("algorithmicallyEnhanced"),
					[other]: capture,
				}),
			),
		).toMatchObject({ originClass: "composite", source: "c2pa_ingredients" });
	});

	it("a composite code the file itself declares still wins", () => {
		const own = editor(
			[layer(PIECE)],
			[
				{
					action: "c2pa.created",
					digitalSourceType: `${IPTC}compositeCapture`,
				},
			],
		);
		expect(
			propose(
				reading({
					[EDIT]: own,
					[PIECE]: plugin("compositeWithTrainedAlgorithmicMedia"),
				}),
			),
		).toMatchObject({
			originClass: "compositeCapture",
			source: "c2pa_ingredients",
		});
	});

	it("reads the photo it was opened from, not a model's reference input, and goes more than one deep", () => {
		const generated = manifest({
			generator: "Example Model",
			actions: [
				{
					action: "c2pa.created",
					digitalSourceType: `${IPTC}trainedAlgorithmicMedia`,
				},
			],
		});
		const base = "urn:c2pa:00000000-0000-0000-0000-000000000004";
		const opened = editor([layer()]);
		opened.ingredients[0] = { ...opened.ingredients[0], active_manifest: base };
		expect(
			propose(reading({ [EDIT]: opened, [base]: generated })),
		).toMatchObject({ originClass: "compositeSynthetic" });

		const reference = editor([layer()]);
		reference.ingredients[0] = {
			...reference.ingredients[0],
			relationship: "inputTo",
			active_manifest: base,
		};
		expect(
			propose(reading({ [EDIT]: reference, [base]: generated })),
		).toMatchObject({ originClass: "composite" });

		// A piece that is itself a composite holding a generative edit.
		const inner = "urn:c2pa:00000000-0000-0000-0000-000000000005";
		expect(
			propose(
				reading({
					[EDIT]: editor([layer(PIECE)]),
					[PIECE]: editor([layer(inner)]),
					[inner]: plugin("compositeWithTrainedAlgorithmicMedia"),
				}),
			),
		).toMatchObject({
			originClass: "compositeWithTrainedAlgorithmicMedia",
			source: "c2pa_ingredient_declared",
		});
	});

	it("stops at a store whose manifests name each other in a loop", () => {
		const looped = reading({
			[EDIT]: editor([layer(PIECE), layer(EDIT)]),
			[PIECE]: editor([layer(EDIT), layer(PIECE)]),
		});
		expect(propose(looped)).toMatchObject({ originClass: "composite" });
		// Nothing in the summary contains itself, so it can be stored as JSON.
		expect(() => JSON.stringify(looped)).not.toThrow();
	});
});
