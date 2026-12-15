// Item 6: sign in the browser, with a test certificate only.
import { Builder, Context, type Signer } from "@contentauth/c2pa-web";
import { bmffHash } from "./bmff-hash.ts";
import { library, typeOf } from "./read.ts";

/**
 * A file with credentials of its own is opened, and kept as the parent, so
 * its history stays in the new manifest; any other is recorded as a capture.
 */
const definition = (
	title: string,
	format: string,
	opts: { edit?: boolean; assertions?: object[] } = {},
) =>
	({
		claim_generator_info: [{ name: "spike-c2pa-web", version: "0.0.0" }],
		title,
		format,
		assertions: [
			...(opts.edit
				? []
				: [
						{
							label: "c2pa.actions.v2",
							data: {
								actions: [
									{
										action: "c2pa.created",
										digitalSourceType:
											"http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture",
									},
								],
							},
						},
					]),
			...(opts.assertions ?? []),
		],
	}) as unknown as Parameters<typeof Builder.fromDefinition>[1];

// c2pa-web checks nothing after signing here: c2patool is the judge.
const context = () => new Context({ verify: { verifyAfterSign: false } });

export async function signEmbedded(file: File, signer: Signer) {
	const t0 = performance.now();
	const type = typeOf(file);
	const builder = await Builder.fromDefinition(
		await library(),
		definition(file.name, type, { edit: true }),
		context(),
	);
	try {
		// The library adds the file itself as the parent.
		await builder.setIntent("edit");
		const bytes = await builder.sign(signer, type, file);
		return { ms: Math.round(performance.now() - t0), bytes };
	} finally {
		await builder.free();
	}
}

/**
 * The library's own way to a sidecar: sign with "no embed". It also returns
 * the whole video, which it has copied into WebAssembly memory.
 */
export async function sidecarPlain(file: File, signer: Signer) {
	const t0 = performance.now();
	const type = typeOf(file);
	const builder = await Builder.fromDefinition(
		await library(),
		definition(file.name, type),
		context(),
	);
	try {
		await builder.setNoEmbed(true);
		const { manifest } = await builder.signAndGetManifestBytes(
			signer,
			type,
			file,
		);
		return { ms: Math.round(performance.now() - t0), bytes: manifest };
	} finally {
		await builder.free();
	}
}

/** The smallest file c2pa-rs takes as an MP4: ftyp and an empty moov. */
function stub(): Blob {
	const box = (type: string, body: number[] = []) => [
		0,
		0,
		0,
		8 + body.length,
		...new TextEncoder().encode(type),
		...body,
	];
	const isom = [...new TextEncoder().encode("isom")];
	return new Blob([
		Uint8Array.from([
			...box("ftyp", [...isom, 0, 0, 2, 0, ...isom]),
			...box("moov"),
		]),
	]);
}

/**
 * A sidecar without holding the video: the page streams the hash, gives it as
 * a finished c2pa.hash.bmff.v3 assertion, and has the library sign that claim
 * against a stand-in of a few bytes. c2pa-rs keeps a hash it is given.
 */
export async function sidecarStreamed(file: File, signer: Signer) {
	const t0 = performance.now();
	const { assertion, boxes, hasCredentials } = await bmffHash(file);
	const t1 = performance.now();
	const builder = await Builder.fromDefinition(
		await library(),
		definition(file.name, "video/mp4", {
			edit: hasCredentials,
			assertions: [{ label: "c2pa.hash.bmff.v3", data: assertion }],
		}),
		context(),
	);
	try {
		if (hasCredentials) {
			// Given here, or the library would take the stand-in as the parent.
			await builder.addIngredientFromBlob(
				{ title: file.name, relationship: "parentOf" } as Parameters<
					typeof builder.addIngredientFromBlob
				>[0],
				"video/mp4",
				file,
			);
			await builder.setIntent("edit");
		}
		await builder.setNoEmbed(true);
		const { manifest } = await builder.signAndGetManifestBytes(
			signer,
			"video/mp4",
			stub(),
		);
		return {
			hashMs: Math.round(t1 - t0),
			signMs: Math.round(performance.now() - t1),
			boxes,
			bytes: manifest,
		};
	} finally {
		await builder.free();
	}
}
