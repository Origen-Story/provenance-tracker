// Item 6: the signature c2pa-web's Signer must return.
//
// The library hands `sign` the claim's bytes and stores what comes back as it
// is: not a bare signature but a whole COSE_Sign1 (RFC 9052), with the
// certificate chain in its protected header, padded to exactly the size that
// was reserved. c2pa-web does not build it and has nowhere to give it the
// certificates, so the page has to.
import type { Signer } from "@contentauth/c2pa-web";

type Bytes = Uint8Array<ArrayBuffer>;

const join = (...parts: Uint8Array[]): Bytes => {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
};

// The little CBOR (RFC 8949) a COSE_Sign1 takes.
function head(major: number, n: number): Bytes {
	const m = major << 5;
	if (n < 24) return Uint8Array.of(m | n);
	if (n < 0x100) return Uint8Array.of(m | 24, n);
	if (n < 0x10000) return Uint8Array.of(m | 25, n >> 8, n & 255);
	return Uint8Array.of(
		m | 26,
		n >>> 24,
		(n >> 16) & 255,
		(n >> 8) & 255,
		n & 255,
	);
}
const bstr = (b: Uint8Array) => join(head(2, b.length), b);
const tstr = (s: string) => {
	const b = new TextEncoder().encode(s);
	return join(head(3, b.length), b);
};
const array = (...items: Uint8Array[]) => join(head(4, items.length), ...items);
const map = (...pairs: Uint8Array[]) =>
	join(head(5, pairs.length / 2), ...pairs);

const ALG_ES256 = Uint8Array.of(0x26); // -7
const LABEL_ALG = Uint8Array.of(0x01);
const LABEL_X5CHAIN = Uint8Array.of(0x18, 0x21); // 33

export function pemBlocks(pem: string): Bytes[] {
	return [
		...pem.matchAll(/-----BEGIN [^-]+-----([\s\S]+?)-----END [^-]+-----/g),
	].map((m) =>
		Uint8Array.from(atob(m[1].replace(/\s/g, "")), (c) => c.charCodeAt(0)),
	);
}

/**
 * An ES256 signer holding its key in the page as a Web Crypto key that cannot
 * be exported. Test certificates only: script in the page can still sign
 * with it, and the PEM text was readable before it was imported.
 */
export async function testSigner(
	certsPem: string,
	keyPem: string,
): Promise<Signer> {
	const certs = pemBlocks(certsPem);
	const key = await crypto.subtle.importKey(
		"pkcs8",
		pemBlocks(keyPem)[0],
		{ name: "ECDSA", namedCurve: "P-256" },
		false,
		["sign"],
	);
	const size = 1024 + certs.reduce((n, c) => n + c.length, 0);
	const protectedHeader = map(
		LABEL_ALG,
		ALG_ES256,
		LABEL_X5CHAIN,
		certs.length === 1 ? bstr(certs[0]) : array(...certs.map(bstr)),
	);
	return {
		alg: "es256",
		reserveSize: async () => size,
		sign: async (claim, reserve) => {
			const toSign = array(
				tstr("Signature1"),
				bstr(protectedHeader),
				bstr(new Uint8Array()),
				bstr(claim),
			);
			const signature = new Uint8Array(
				await crypto.subtle.sign(
					{ name: "ECDSA", hash: "SHA-256" },
					key,
					toSign,
				),
			);
			const cose = (pad: number) =>
				join(
					Uint8Array.of(0xd2), // tag 18, COSE_Sign1
					array(
						bstr(protectedHeader),
						map(tstr("pad"), bstr(new Uint8Array(pad))),
						Uint8Array.of(0xf6), // the claim is kept beside it, not inside
						bstr(signature),
					),
				);
			// 256 and over, so the padding's own length always takes 3 bytes.
			const pad = 256 + reserve - cose(256).length;
			const out = cose(pad);
			if (pad < 256 || out.length !== reserve)
				throw new Error(`COSE is ${out.length} bytes, ${reserve} reserved`);
			return out;
		},
	};
}
