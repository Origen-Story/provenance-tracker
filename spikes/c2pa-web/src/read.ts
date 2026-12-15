// Items 1 and 2: read Content Credentials in the browser with c2pa-web, with
// the same settings the app gives c2pa-node.
import { Context, createC2pa, Reader, type C2pa } from "@contentauth/c2pa-web";
import wasmSrc from "@contentauth/c2pa-web/resources/c2pa.wasm?url";
import trustAnchors from "../../../tools/trust-lists/C2PA-TRUST-LIST.pem?raw";
import tsaAnchors from "../../../tools/trust-lists/C2PA-TSA-TRUST-LIST.pem?raw";

/** c2pa-web refuses anything over 1 GB unless told otherwise. */
const MAX_BYTES = 2 ** 43;

// The app's own settings (packages/core-node/src/extract/c2pa-library.ts:
// readerSettings and withTimeStampAnchors). Copied, because that module also
// loads node:fs; both functions are pure and could move to packages/core.
class TrackerContext extends Context {
	override async toJson(
		options?: Parameters<Context["toJson"]>[0],
	): Promise<string> {
		const wire = JSON.parse(await super.toJson(options));
		wire.trust.anchors = [
			...(wire.trust.anchors ?? []),
			{
				trust_anchors: tsaAnchors,
				trust_uri: "tsa_system_anchors",
				trust_kind: "tsa",
			},
		];
		return JSON.stringify(wire);
	}
}

export const readerContext = (maxSizeInBytes?: number) =>
	new TrackerContext(
		{
			trust: { trustAnchors },
			verify: {
				verifyTrust: true,
				remoteManifestFetch: false,
				ocspFetch: false,
			},
		},
		maxSizeInBytes ? { maxSizeInBytes } : undefined,
	);

let loading: Promise<C2pa> | undefined;
export const library = () => (loading ??= createC2pa({ wasmSrc }));

const TYPES: Record<string, string> = {
	mp4: "video/mp4",
	mov: "video/quicktime",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
};
export const typeOf = (file: File) =>
	file.type || TYPES[file.name.split(".").pop()!.toLowerCase()] || "";

export async function readCredentials(
	file: File,
	opts: { defaultLimit?: boolean } = {},
) {
	const t0 = performance.now();
	const c2pa = await library();
	const t1 = performance.now();
	const reader = await Reader.fromBlob(
		c2pa,
		typeOf(file),
		file,
		readerContext(opts.defaultLimit ? undefined : MAX_BYTES),
	);
	const t2 = performance.now();
	const store = reader ? await reader.manifestStore() : null;
	const json = reader ? await reader.json() : null;
	await reader?.free();
	return {
		size: file.size,
		loadMs: Math.round(t1 - t0),
		readMs: Math.round(t2 - t1),
		/** manifestStore(): objects, as the worker sends them. */
		store,
		/** json(): the same store as the JSON text c2pa-node's json() parses. */
		json,
	};
}
