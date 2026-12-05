import { describe, expect, it } from "vitest";
import { signsAsLine } from "../../../src/client/catalog/output/signs-as.ts";

const ok = { configured: true, problem: null };

describe("signsAsLine", () => {
	it("is ready only when the identity, if set up, can be used too", () => {
		expect(signsAsLine(ok, ok)).toMatchObject({ ready: true, status: "ready" });
		expect(
			signsAsLine(ok, { configured: false, problem: "none" }).text,
		).toMatch(/no identity is added/);
		const broken = signsAsLine(ok, {
			configured: true,
			problem: "The certificate file is not where the settings point",
		});
		expect(broken).toMatchObject({ ready: false, status: "needs attention" });
		expect(broken.text).toMatch(
			/^Your identity: The certificate file is not where/,
		);
	});
	it("puts the signing certificate's own problem first", () => {
		expect(
			signsAsLine(
				{ configured: true, problem: "The private key file is not there" },
				{ configured: true, problem: "anything" },
			).text,
		).toBe("The private key file is not there");
		expect(signsAsLine({ configured: false, problem: null }, null).status).toBe(
			"not set up",
		);
	});
});
