// A file whose identity names its issuer by a web address, for tests (D109):
// a short WAV signed with a throwaway certificate, carrying a CAWG identity
// of the kind Adobe's services write (an identity claims aggregation), whose
// issuer is a `did:web`. To check one, a reader asks that address for the
// issuer's key. The identity's own signature is zeros: these tests are about
// the asking, which comes before the signature is looked at.

import { createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	COSE_ALG,
	COSE_SIGN1_TAG,
	Tagged,
	cbor,
	type CborValue,
} from "@provenancetracker/core/manifest/cose.ts";
import type { LoadedLibrary } from "../../src/extract/c2pa-library.ts";
import { toneWav } from "./web-pointing.ts";

/** A COSE_Sign1 around a credential, its signature all zeros. */
function unsignedCredential(credential: object): Buffer {
	const headers = new Map<CborValue, CborValue>([
		[1, COSE_ALG.ed25519],
		[3, "application/vc"], // content type
	]);
	return Buffer.from(
		cbor(
			new Tagged(COSE_SIGN1_TAG, [
				cbor(headers),
				new Map(),
				Buffer.from(JSON.stringify(credential)),
				new Uint8Array(64),
			]),
		),
	);
}

/**
 * Write `name` in `dir`, carrying an identity issued by `issuer`.
 * @param issuer a did:web; one on localhost is asked over plain http
 */
export async function webIdentityWav(
	loaded: LoadedLibrary,
	cert: { certificate: string; privateKey: string },
	dir: string,
	issuer: string,
	name = "identified.wav",
): Promise<string> {
	const { lib, context } = loaded;
	const plain = path.join(dir, `plain-${name}`);
	writeFileSync(plain, toneWav());
	const builder = await lib.Builder.withJsonAsync(
		{
			claim_generator_info: [{ name: "provenancetracker-test", version: "0" }],
			title: name,
			format: "audio/wav",
			assertions: [
				{
					label: "c2pa.actions.v2",
					data: {
						actions: [
							{
								action: "c2pa.created",
								digitalSourceType:
									"http://cv.iptc.org/newscodes/digitalsourcetype/digitalCreation",
							},
						],
					},
				},
			],
		} as never,
		context,
	);
	const key = createPrivateKey(readFileSync(cert.privateKey)).export({
		type: "pkcs8",
		format: "pem",
	});
	const claim = lib.CallbackSigner.newSigner(
		{
			alg: "es256",
			certs: [readFileSync(cert.certificate)],
			reserveSize: 12000,
			directCoseHandling: false,
		},
		async (data: Buffer) =>
			sign("sha256", data, { key, dsaEncoding: "ieee-p1363" }),
	);
	const holder = lib.CallbackCredentialHolder.newCallbackCredentialHolder(
		4096,
		"cawg.identity_claims_aggregation",
		async (payload) =>
			unsignedCredential({
				"@context": [
					"https://www.w3.org/ns/credentials/v2",
					"https://cawg.io/identity/1.1/ica/context/",
				],
				type: ["VerifiableCredential", "IdentityClaimsAggregationCredential"],
				issuer,
				validFrom: "2026-12-01T00:00:00Z",
				credentialSubject: {
					verifiedIdentities: [
						{
							type: "cawg.social_media",
							username: "test-person",
							uri: "https://social.example.invalid/test-person",
							verifiedAt: "2026-12-01T00:00:00Z",
							provider: {
								id: "https://social.example.invalid",
								name: "Example",
							},
						},
					],
					c2paAsset: {
						referenced_assertions: payload.referencedAssertions.map((r) => ({
							url: r.url,
							hash: Buffer.from(r.hash).toString("base64"),
							...(r.alg ? { alg: r.alg } : {}),
						})),
						sig_type: payload.sigType,
					},
				},
			}),
	);
	const identity =
		await lib.IdentityAssertionBuilder.identityBuilderForCredentialHolder(
			holder,
		);
	identity.addReferencedAssertions(["c2pa.actions.v2"]);
	const signer = lib.IdentityAssertionSigner.new(claim.getHandle());
	signer.addIdentityAssertion(identity);
	const file = path.join(dir, name);
	await builder.signAsync(
		signer,
		{ path: plain, mimeType: "audio/wav" },
		{ path: file },
	);
	return file;
}
