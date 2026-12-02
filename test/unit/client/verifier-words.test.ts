import { describe, expect, it } from "vitest";
import type {
	FileCarries,
	SourceReveal,
} from "../../../src/client/catalog/api.ts";
import { verifierLines } from "../../../src/client/catalog/output/verifier-words.ts";

const source = (assetId: number, uris: string[] = []): SourceReveal => ({
	assetId,
	title: `source ${assetId}`,
	parent: false,
	reveal: {
		manifests: 1,
		signers: ["Example Camera Co"],
		generators: [],
		otherAssertions: 0,
		items: uris.map((uri) => ({
			uri,
			manifest: "m",
			label: "",
			kind: "location",
			what: "Where it was made",
			values: [],
			redactable: true,
		})),
	},
});

const cut = (over: Partial<FileCarries> = {}): FileCarries => ({
	assetId: 1,
	title: "film.mp4",
	role: "cut",
	read: true,
	details: [],
	more: 0,
	...over,
});

const base = {
	signerName: "Example Films" as string | null,
	identityName: null as string | null,
	hasStatement: true,
	sources: 14,
	reveals: [source(2, ["a", "b"]), source(3), source(4)],
	choice: { redact: new Set<string>(), leaveOut: new Set<number>() },
	filesCarry: [cut()],
};

const texts = (input: typeof base) => verifierLines(input).map((l) => l.text);

describe("verifierLines", () => {
	it("says who signs, the origin and its sources, and whose credentials go in", () => {
		expect(texts(base)).toEqual([
			"Signed by Example Films, with your statement",
			"Its origin, with each of its 14 sources listed by name and source type",
			"The own Content Credentials of 3 sources, followed back to their signers",
			"File names only from the tracker: never this machine's folder paths, its history or its settings",
		]);
	});

	it("counts what is left out and removed, only in sources kept in", () => {
		const lines = texts({
			...base,
			choice: {
				redact: new Set(["a"]),
				leaveOut: new Set([3, 4]),
			},
		});
		expect(lines).toContain(
			"The own Content Credentials of 1 source, followed back to their signers, with 1 item removed",
		);
		expect(lines).toContain(
			"2 sources with their own credentials left out: name and source type only",
		);
		// A redaction inside a source left out is not counted as removed.
		expect(
			texts({
				...base,
				choice: { redact: new Set(["a"]), leaveOut: new Set([2]) },
			}).join(" "),
		).not.toContain("removed");
	});

	it("warns when there is no statement, or the cut's own metadata tells or is not read", () => {
		const none = verifierLines({ ...base, hasStatement: false });
		expect(none[0].text).toBe("Signed by Example Films");
		expect(none[1]).toEqual({
			text: "No statement yet: write one on the Statement tab",
			warn: true,
		});
		const telling = verifierLines({
			...base,
			filesCarry: [
				cut({ details: [{ tag: "Path", value: "D:\\x", kind: "path" }] }),
			],
		});
		expect(telling.find((l) => l.warn)?.text).toMatch(
			/^The cut's own metadata, which names/,
		);
		const unread = verifierLines({
			...base,
			filesCarry: [cut({ read: false })],
		});
		expect(unread.find((l) => l.warn)?.text).toMatch(/not read yet/);
	});

	it("warns, and names no signer, when nothing signs the project here", () => {
		expect(verifierLines({ ...base, signerName: null })[0]).toEqual({
			text: "Nothing signs this project on this machine yet: set it up above (it will be signed, with your statement)",
			warn: true,
		});
	});

	it("names the identity beside the signer when one is set up", () => {
		expect(texts({ ...base, identityName: "A. Maker" })[0]).toBe(
			"Signed by Example Films, with the identity of A. Maker, with your statement",
		);
	});
});
