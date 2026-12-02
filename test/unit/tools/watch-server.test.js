import { afterEach, describe, it, expect } from "vitest";
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	isEdit,
	runWatched,
	signature,
	snapshot,
} from "../../../scripts/lib/watch-server.mjs";

const temps = [];
afterEach(() => {
	for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

function codeFolder() {
	const dir = realpathSync.native(mkdtempSync(path.join(tmpdir(), "pt-watch-")));
	temps.push(dir);
	const code = path.join(dir, "code");
	mkdirSync(path.join(code, "lib"), { recursive: true });
	// A program that stays up until it is stopped.
	writeFileSync(path.join(code, "main.mjs"), "setInterval(() => {}, 1000);\n");
	writeFileSync(path.join(code, "lib", "module.ts"), "export const a = 1;\n");
	writeFileSync(path.join(code, "notes.txt"), "not code\n");
	return code;
}

/** Wait until `check` holds, or fail after `ms`. */
async function until(check, ms = 5000) {
	const end = Date.now() + ms;
	while (!check()) {
		if (Date.now() > end) throw new Error("timed out");
		await new Promise((r) => setTimeout(r, 25));
	}
}

describe("the dev server's watcher", () => {
	it("counts a new size or modification time as an edit, once, and nothing else", () => {
		const code = codeFolder();
		const file = path.join(code, "lib", "module.ts");
		const seen = snapshot([code]);
		expect([...seen.keys()].map((f) => path.relative(code, f)).sort()).toEqual([
			"lib" + path.sep + "module.ts",
			"main.mjs",
		]);
		expect(isEdit(seen, file, signature(file))).toBe(false);
		expect(isEdit(seen, file, "1:99")).toBe(true);
		expect(isEdit(seen, file, "1:99")).toBe(false);
		expect(isEdit(seen, path.join(code, "new.js"), "2:5")).toBe(true);
		expect(isEdit(seen, file, null)).toBe(true); // deleted
		expect(isEdit(seen, path.join(code, "gone.js"), null)).toBe(false);
		expect(isEdit(seen, path.join(code, "notes.txt"), "3:1")).toBe(false);
	});

	it("restarts the program for an edit, not for a new last-access time", async () => {
		const code = codeFolder();
		const file = path.join(code, "lib", "module.ts");
		// Whole seconds, so setting the access time again leaves this exactly as it is.
		const modified = new Date("2026-12-01T09:00:00Z");
		utimesSync(file, new Date("2026-11-30T09:00:00Z"), modified);

		const starts = [];
		const lines = [];
		const watcher = runWatched({
			roots: [code],
			args: [path.join(code, "main.mjs")],
			stdio: "ignore",
			log: (line) => lines.push(line),
			onStart: (child) => starts.push(child.pid),
			delay: 20,
		});
		try {
			await until(() => starts.length === 1);

			// What reading a file does on Windows: a new access time, and nothing else.
			utimesSync(file, new Date(), modified);
			await new Promise((r) => setTimeout(r, 600));
			expect(starts).toHaveLength(1);
			expect(lines).toEqual([]);

			writeFileSync(file, "export const a = 2;\n");
			await until(() => starts.length === 2);
			expect(lines).toEqual([
				`Restarting: ${path.relative(process.cwd(), file)} was edited`,
			]);
		} finally {
			await watcher.stop();
		}
	});
});
