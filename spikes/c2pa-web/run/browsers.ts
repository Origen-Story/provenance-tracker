// Run the page's functions in a real browser and keep what they return.
// node run/browsers.ts <chrome|edge|firefox|pwfirefox|webkit|electron> <case>…
// chrome, edge and firefox are the installed browsers. webkit and pwfirefox are
// Playwright's builds: WebKit is the nearest to Safari that runs on Windows,
// and the installed Firefox cannot be handed a folder by its driver.
// A case is a function on window.spike, with a file's name for those that
// take one: read:pixel hashWasm:big6 match folder support
// Each case gets a browser of its own, so its peak memory is its own.
import { execFileSync, spawn } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { media, RESULTS, save, SITE, WORK } from "./work.ts";

const [which, ...cases] = process.argv.slice(2);

const TYPES: Record<string, string> = {
	".html": "text/html",
	".js": "text/javascript",
	".wasm": "application/wasm",
};
const server = createServer((req, res) => {
	const name = new URL(req.url!, "http://x").pathname.slice(1) || "index.html";
	const file = path.join(SITE, name);
	if (!file.startsWith(SITE) || !existsSync(file)) {
		res.writeHead(404).end();
		return;
	}
	res.writeHead(200, {
		"content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
	});
	createReadStream(file).pipe(res);
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

/** What a run needs of any browser. */
interface Driver {
	version: string;
	pid: number | null;
	pick(id: string, files: string[]): Promise<void>;
	call(fn: string): Promise<unknown>;
	drop?(folder: string): Promise<void>;
	close(): Promise<void>;
}

const EXE: Record<string, string> = {
	chrome: "C:/Program Files/Google/Chrome/Application/chrome.exe",
	edge: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
	firefox: "C:/Program Files/Mozilla Firefox/firefox.exe",
};
const LONG = 30 * 60 * 1000;
/** A run with no answer after this long is recorded as a hang. */
const GIVE_UP = Number(process.env.SPIKE_GIVE_UP_S ?? 240) * 1000;

const asked = new Set<string>();

const callSpike = (page: Page, fn: string) =>
	page.evaluate(
		async (name) =>
			JSON.parse(
				JSON.stringify(
					await (
						window as unknown as {
							spike: Record<string, () => unknown>;
						}
					).spike[name](),
				) ?? "null",
			),
		fn,
	);

function driver(
	browser: Browser,
	page: Page,
	version: string,
	pid: number | null,
	close: () => Promise<void>,
): Driver {
	return {
		version,
		pid,
		pick: async (id, files) => {
			const el = (await page.$(`#${id}`)) as unknown as {
				uploadFile(...f: string[]): Promise<void>;
			};
			await el.uploadFile(...files.map((f) => path.resolve(f)));
		},
		call: (fn) => callSpike(page, fn),
		drop: async (folder) => {
			const cdp = await page.createCDPSession();
			const at = await page.$eval("#drop", (d) => {
				d.scrollIntoView();
				const r = d.getBoundingClientRect();
				return { x: r.x + 20, y: r.y + 20 };
			});
			const data = {
				items: [],
				files: [path.resolve(folder)],
				dragOperationsMask: 1,
			};
			for (const type of ["dragEnter", "dragOver", "drop"] as const)
				await cdp.send("Input.dispatchDragEvent", { type, ...at, data });
		},
		close,
	};
}

async function open(): Promise<Driver> {
	if (which === "webkit" || which === "pwfirefox") {
		const { webkit, firefox } = await import("playwright-core");
		const browser = await (which === "webkit" ? webkit : firefox).launch();
		const page = await browser.newPage();
		page.setDefaultTimeout(LONG);
		await page.goto(address);
		await page.waitForSelector("html[data-ready]", { state: "attached" });
		return {
			version: `Playwright ${browser.browserType().name()} ${browser.version()}`,
			pid: null,
			pick: (id, files) =>
				page.setInputFiles(`#${id}`, files.length === 1 ? files[0] : files),
			call: (fn) =>
				page.evaluate(
					async (name) =>
						JSON.parse(
							JSON.stringify(
								await (
									window as unknown as {
										spike: Record<string, () => unknown>;
									}
								).spike[name](),
							) ?? "null",
						),
					fn,
				),
			close: () => browser.close(),
		};
	}
	if (which === "electron") {
		const exe = path.resolve(
			import.meta.dirname,
			"../node_modules/electron/dist/electron.exe",
		);
		// A free port, asked for and let go; Electron's own "listening" line does
		// not reach a pipe on Windows.
		const probe = createServer().listen(0, "127.0.0.1");
		await new Promise((ok) => probe.once("listening", ok));
		const { port } = probe.address() as AddressInfo;
		await new Promise((ok) => probe.close(ok));
		const child = spawn(
			exe,
			[
				`--remote-debugging-port=${port}`,
				`--user-data-dir=${mkdtempSync(path.join(tmpdir(), "spike-electron-"))}`,
				path.resolve(import.meta.dirname, "electron-main.mjs"),
			],
			{ env: { ...process.env, SPIKE_SITE: SITE }, stdio: "ignore" },
		);
		const until = Date.now() + 30_000;
		let browser: Browser | undefined;
		while (!browser) {
			try {
				browser = await puppeteer.connect({
					browserURL: `http://127.0.0.1:${port}`,
					defaultViewport: null,
					protocolTimeout: LONG,
				});
			} catch (err) {
				if (Date.now() > until) {
					child.kill();
					throw err;
				}
				await new Promise((ok) => setTimeout(ok, 300));
			}
		}
		const connected = browser;
		const target = await connected.waitForTarget((t) => t.type() === "page");
		const page = (await target.page())!;
		await page.waitForSelector("html[data-ready]");
		const version = await page.evaluate(() => navigator.userAgent);
		return driver(connected, page, version, child.pid!, async () => {
			await connected.close().catch(() => {});
			child.kill();
		});
	}
	const browser = await puppeteer.launch({
		browser: which === "firefox" ? "firefox" : "chrome",
		executablePath: EXE[which],
		headless: true,
		protocolTimeout: LONG,
	});
	const page = await browser.newPage();
	page.on("pageerror", (e) =>
		console.error("page error:", String(e).slice(0, 300)),
	);
	page.on("workercreated", (w) =>
		(w as unknown as { on(e: string, f: (x: unknown) => void): void }).on(
			"error",
			(e) => console.error("worker error:", String(e).slice(0, 300)),
		),
	);
	// Every address the page or its worker asks for, to see that nothing leaves.
	page.on("request", (q) => asked.add(q.url().slice(0, 90)));
	await page.goto(address);
	await page.waitForSelector("html[data-ready]");
	return driver(
		browser,
		page,
		await browser.version(),
		browser.process()?.pid ?? null,
		() => browser.close(),
	);
}

/**
 * Peak private memory of each of the browser's processes, as Windows counts
 * it (PeakPagedMemorySize64). Their sum is a little high: the peaks need not
 * have come together.
 */
function memory(pid: number) {
	const text = execFileSync(
		"powershell.exe",
		[
			"-NoProfile",
			"-Command",
			`$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, CommandLine
$ids = @(${pid}); do { $n = $ids.Count; $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId | Sort-Object -Unique) } while ($ids.Count -gt $n)
$ids | ForEach-Object { $i = $_; $p = Get-Process -Id $i -ErrorAction SilentlyContinue; if ($p) { $c = ($all | Where-Object ProcessId -eq $i).CommandLine; $type = if ($c -match '--type=([a-z-]+)') { $Matches[1] } else { 'main' }; [pscustomobject]@{ type = $type; now = $p.PagedMemorySize64; peak = $p.PeakPagedMemorySize64; peakWorkingSet = $p.PeakWorkingSet64 } } } | ConvertTo-Json -AsArray -Compress`,
		].map((a) => a.replace(" -AsArray", "")),
		{ encoding: "utf8" },
	);
	const parsed = JSON.parse(text) as unknown;
	const list = (Array.isArray(parsed) ? parsed : [parsed]) as Array<{
		type: string;
		now: number;
		peak: number;
		peakWorkingSet: number;
	}>;
	const mb = (n: number) => Math.round(n / 1e6);
	const renderers = list.filter((p) => p.type === "renderer");
	return {
		sumNowMB: mb(list.reduce((n, p) => n + p.now, 0)),
		sumPeakMB: mb(list.reduce((n, p) => n + p.peak, 0)),
		rendererPeakMB: mb(Math.max(0, ...renderers.map((p) => p.peak))),
		rendererPeakWorkingSetMB: mb(
			Math.max(0, ...renderers.map((p) => p.peakWorkingSet)),
		),
	};
}

const SIGNS = ["signEmbedded", "sidecarPlain", "sidecarStreamed"];
let failed = 0;

for (const spec of cases) {
	const [fn, name] = spec.split(":");
	const d = await open();
	const result: Record<string, unknown> = { browser: d.version, case: spec };
	try {
		if (name) await d.pick("file", [media.media[name]]);
		if (SIGNS.includes(fn)) {
			await d.pick("cert", [media.cert]);
			await d.pick("key", [media.key]);
		}
		if (fn === "match") {
			await d.pick("folder", [media.folder]);
			await d.pick("xml", [media.xml]);
		}
		if (fn === "folder") await d.pick("folder", [media.folder]);
		if (fn === "drop") {
			await d.drop!(media.folder);
			const until = Date.now() + 60_000;
			while (!(await d.call("dropped")) && Date.now() < until)
				await new Promise((ok) => setTimeout(ok, 200));
		}
		if (d.pid) result.memoryBefore = memory(d.pid);
		const before = Date.now();
		result.value = await Promise.race([
			d.call(fn === "drop" ? "folder" : fn),
			new Promise((_, no) =>
				setTimeout(
					() => no(new Error(`No answer after ${GIVE_UP / 1000} s`)),
					GIVE_UP,
				).unref(),
			),
		]);
		result.wallMs = Date.now() - before;
	} catch (err) {
		failed++;
		result.error = String((err as Error).message ?? err).slice(0, 600);
	}
	try {
		if (d.pid) result.memoryAfter = memory(d.pid);
	} catch {
		result.memoryAfter = "the browser was gone";
	}
	await d.close().catch(() => {});
	const v = result.value as Record<string, unknown> | null | undefined;
	if (v && typeof v.bytes === "string") {
		const { writeFileSync } = await import("node:fs");
		const out = path.join(WORK, `out-${which}-${fn}-${name}.bin`);
		writeFileSync(out, Buffer.from(v.bytes, "base64"));
		v.bytes = out;
	}
	save(`${which}-${spec.replace(":", "-")}`, result);
	const brief = Object.fromEntries(
		Object.entries(v ?? {}).filter(
			([k]) => !["store", "json", "parsed"].includes(k),
		),
	);
	console.log(
		`${which} ${spec}`,
		JSON.stringify({
			...brief,
			...(result.error ? { error: result.error } : {}),
			before: result.memoryBefore,
			after: result.memoryAfter,
		}),
	);
}
server.close();
if (asked.size) console.log("asked for:", [...asked]);
console.log(
	`${cases.length - failed} of ${cases.length} ran; kept in ${RESULTS}`,
);
process.exit(0);
