import { describe, expect, it } from "vitest";
import {
	chooseFolder,
	DIALOG_PROMPT,
	folderDialogPrograms,
	folderFromOutput,
	type DialogProgram,
	type Ran,
} from "../src/folder-dialog.ts";

/** A stand-in for running programs: no dialog is ever shown in a test. */
function programs(answers: Record<string, Ran>) {
	const tried: string[] = [];
	const run = async (p: DialogProgram): Promise<Ran> => {
		tried.push(p.file);
		return answers[p.file] ?? { code: null, stdout: "" };
	};
	return { run, tried };
}

describe("folderDialogPrograms", () => {
	it("tries PowerShell 7, then Windows PowerShell, on Windows; osascript on macOS; zenity, then kdialog, elsewhere", () => {
		expect(folderDialogPrograms("win32").map((p) => p.file)).toEqual([
			"pwsh.exe",
			"powershell.exe",
		]);
		expect(folderDialogPrograms("darwin").map((p) => p.file)).toEqual([
			"osascript",
		]);
		expect(folderDialogPrograms("linux").map((p) => p.file)).toEqual([
			"zenity",
			"kdialog",
		]);
	});

	it("runs PowerShell without a profile, in a single-threaded apartment, with the fixed prompt", () => {
		const [pwsh] = folderDialogPrograms("win32");
		expect(pwsh.args.slice(0, 4)).toEqual([
			"-NoProfile",
			"-NonInteractive",
			"-STA",
			"-Command",
		]);
		expect(pwsh.args[4]).toContain(`'${DIALOG_PROMPT}'`);
	});
});

describe("folderFromOutput", () => {
	it("takes the first line, drops a trailing slash except at the root, and reads nothing as no folder", () => {
		expect(folderFromOutput("D:\\Films\\Night Market\r\n")).toBe(
			"D:\\Films\\Night Market",
		);
		expect(folderFromOutput("/Users/a/Films/\n")).toBe("/Users/a/Films");
		expect(folderFromOutput("/\n")).toBe("/");
		expect(folderFromOutput("Café Ñ\n")).toBe("Café Ñ");
		expect(folderFromOutput("")).toBe(null);
		expect(folderFromOutput("\r\n")).toBe(null);
	});
});

describe("chooseFolder", () => {
	it("answers with the folder picked", async () => {
		const { run } = programs({
			"pwsh.exe": { code: 0, stdout: "D:\\Films\\New\r\n" },
		});
		expect(await chooseFolder("win32", run)).toBe("D:\\Films\\New");
	});

	it("moves on to the next program when one is not on this machine", async () => {
		const { run, tried } = programs({
			"powershell.exe": { code: 0, stdout: "C:\\Projects\r\n" },
		});
		expect(await chooseFolder("win32", run)).toBe("C:\\Projects");
		expect(tried).toEqual(["pwsh.exe", "powershell.exe"]);
	});

	it("answers null when the dialog is closed without a folder, and tries nothing else", async () => {
		const { run, tried } = programs({ zenity: { code: 1, stdout: "" } });
		expect(await chooseFolder("linux", run)).toBe(null);
		expect(tried).toEqual(["zenity"]);
		const cancelled = programs({ "pwsh.exe": { code: 0, stdout: "" } });
		expect(await chooseFolder("win32", cancelled.run)).toBe(null);
	});

	it("says to paste the path when no program can show the dialog", async () => {
		const { run, tried } = programs({});
		await expect(chooseFolder("linux", run)).rejects.toThrow(
			/Paste the folder's path/,
		);
		expect(tried).toEqual(["zenity", "kdialog"]);
	});
});
