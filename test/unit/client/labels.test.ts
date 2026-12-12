import { describe, expect, it } from "vitest";
import {
	IDENTITY_STATUS,
	midSentence,
	SIGNATURE_SHOWS,
	signatureTone,
	signedStatus,
} from "../../../src/client/catalog/labels.ts";
import * as viewer from "../../../public-viewer/src/model.js";

describe("midSentence", () => {
	it("lowers only the first letter, so C2PA keeps its capitals", () => {
		expect(
			midSentence(signedStatus({ status: "valid", contentMatches: true })),
		).toBe("unchanged since signing, signer on the C2PA trust list");
		expect(midSentence("")).toBe("");
	});
});

describe("how a signed copy's status reads (D106)", () => {
	it("says unchanged only when its reading said the content matched", () => {
		expect(
			signedStatus({ status: "unrecognised_issuer", contentMatches: true }),
		).toBe("Unchanged since signing, signer not verified");
		expect(
			signedStatus({ status: "unrecognised_issuer", contentMatches: false }),
		).toBe("Signature valid, content not checked, signer not verified");
		expect(signedStatus({ status: "", contentMatches: false })).toBe(
			"not read back",
		);
	});

	it("gives a signer nobody vouched for a tone of its own", () => {
		expect(signatureTone("valid")).toBe("good");
		expect(signatureTone("unrecognised_issuer")).toBe("caution");
		expect(signatureTone("invalid")).toBe("bad");
		expect(signatureTone("hash_mismatch")).toBe("bad");
	});

	it("says what a signature shows in the same words as the public viewer", () => {
		expect(SIGNATURE_SHOWS).toBe(viewer.SIGNATURE_SHOWS);
	});

	it("words an identity nobody vouched for as the public viewer does", () => {
		expect(IDENTITY_STATUS.unrecognised_issuer).toBe(
			"self-declared, not verified",
		);
		expect(
			viewer.identityVerdict({
				status: "unrecognised_issuer",
				name: "A",
				roles: [],
			})?.headline,
		).toContain(IDENTITY_STATUS.unrecognised_issuer);
	});
});
