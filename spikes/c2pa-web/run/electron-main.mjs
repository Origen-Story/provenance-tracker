/* global process, URL, Response */
// Item 7: the built page, unchanged, in an Electron window with Electron's
// safe settings. It is served by a protocol of its own, because the library
// fetches its WebAssembly, which a file:// page may not do.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { app, BrowserWindow, protocol } from "electron";

const SITE = process.env.SPIKE_SITE;
const TYPES = {
	".html": "text/html",
	".js": "text/javascript",
	".wasm": "application/wasm",
};
protocol.registerSchemesAsPrivileged([
	{
		scheme: "app",
		privileges: { standard: true, secure: true, supportFetchAPI: true },
	},
]);
// Not awaited at the top level: Electron is not ready until this module has
// finished loading, so that would wait for itself.
app.whenReady().then(async () => {
	protocol.handle("app", async (req) => {
		const file = path.join(SITE, new URL(req.url).pathname);
		if (!file.startsWith(path.resolve(SITE)))
			return new Response(null, { status: 404 });
		return new Response(await readFile(file), {
			headers: { "content-type": TYPES[path.extname(file)] ?? "" },
		});
	});
	const window = new BrowserWindow({
		show: false,
		webPreferences: {
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
		},
	});
	await window.loadURL("app://spike/index.html");
});
