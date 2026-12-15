// The page: buttons for a person, and the same functions on window.spike for
// the runs in run/browsers.ts.
import { testSigner } from "./cose.ts";
import {
	fromDrop,
	fromHandle,
	fromInput,
	support,
	type Picked,
} from "./folders.ts";
import { hashWithViewer, hashWithWasm, hashWithWebCrypto } from "./hash.ts";
import { bareReads } from "./memory.ts";
import { readCredentials } from "./read.ts";
import { sidecarPlain, sidecarStreamed, signEmbedded } from "./sign.ts";
import { matchTimeline } from "./timeline.ts";

const $ = <T extends HTMLElement>(id: string) =>
	document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const file = (id = "file") => {
	const f = input(id).files?.[0];
	if (!f) throw new Error(`Pick a file first (${id})`);
	return f;
};
const signer = async () =>
	testSigner(await file("cert").text(), await file("key").text());

let handed: { by: string; files: Picked[] } | null = null;
const picked = (): Picked[] =>
	input("folder").files?.length
		? fromInput(input("folder").files!)
		: (handed?.files ?? []);

const base64 = (bytes: Uint8Array) =>
	new Promise<string>((ok) => {
		const r = new FileReader();
		r.onload = () => ok(String(r.result).split(",")[1] ?? "");
		r.readAsDataURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
	});
const portable = async <T extends { bytes: Uint8Array }>(r: T) => ({
	...r,
	bytes: await base64(r.bytes),
});

const spike = {
	support,
	read: () => readCredentials(file()),
	readWithDefaultLimit: () => readCredentials(file(), { defaultLimit: true }),
	bare256: () => bareReads(file(), 256),
	bare16: () => bareReads(file(), 16),
	hashWasm: () => hashWithWasm(file()),
	hashViewer: () => hashWithViewer(file()),
	hashWebCrypto: () => hashWithWebCrypto(file()),
	folder: () => ({
		by: input("folder").files?.length ? "input" : (handed?.by ?? "nothing"),
		count: picked().length,
		withPath: picked().filter((p) => p.path.includes("/")).length,
		bytes: picked().reduce((n, p) => n + p.file.size, 0),
		sample: picked()[0]?.path ?? null,
	}),
	match: () => matchTimeline(file("xml"), picked()),
	signEmbedded: async () =>
		portable(await signEmbedded(file(), await signer())),
	sidecarPlain: async () =>
		portable(await sidecarPlain(file(), await signer())),
	sidecarStreamed: async () =>
		portable(await sidecarStreamed(file(), await signer())),
	dropped: () => handed !== null,
};
export type Spike = typeof spike;
Object.assign(window, { spike });

async function show(run: () => unknown) {
	const out = $("out");
	out.textContent = "Working…";
	try {
		out.textContent = JSON.stringify(await run(), null, 2);
	} catch (err) {
		out.textContent = String(err);
	}
}
const onClick = (id: string, run: () => unknown) =>
	$(id).addEventListener("click", () => void show(run));

function save(name: string, bytes: Uint8Array) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
	a.download = name;
	a.click();
}

onClick("read", spike.read);
onClick("hash", spike.hashWasm);
onClick("match", async () => {
	const { parsed: _parsed, ...rest } = await spike.match();
	return rest;
});
onClick("picker", async () => {
	const pick = (
		window as unknown as {
			showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
		}
	).showDirectoryPicker;
	if (!pick) return "This browser has no showDirectoryPicker";
	handed = { by: "picker", files: await fromHandle(await pick()) };
	return spike.folder();
});
onClick("sign", async () => {
	const { bytes, ms } = await signEmbedded(file(), await signer());
	save(`signed-${file().name}`, bytes);
	return { ms, size: bytes.length };
});
onClick("sidecar", async () => {
	const { bytes, ...rest } = await sidecarStreamed(file(), await signer());
	save(file().name.replace(/\.[^.]+$/, ".c2pa"), bytes);
	return { ...rest, size: bytes.length };
});

const drop = $("drop");
drop.addEventListener("dragover", (e) => e.preventDefault());
drop.addEventListener("drop", (e) => {
	e.preventDefault();
	void show(async () => {
		handed = await fromDrop(e.dataTransfer!.items);
		return spike.folder();
	});
});
document.documentElement.dataset.ready = "yes";
