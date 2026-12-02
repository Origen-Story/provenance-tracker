// The system's own folder dialog, for the app's "Choose folder…" button
// (D90). A web page cannot read a folder's path, so the server opens the
// dialog on this machine and answers with what was picked. That is only
// right when the person at the page is at this machine: the server offers it
// only when it listens on loopback (src/server/app.ts).
//
// Each platform has one or two programs that can show the dialog. They are
// tried in order; a missing program moves on to the next, and when none is
// there the person is told to paste the path instead. No value from a
// request reaches a command: the prompt is fixed here.

import { execFile } from "node:child_process";
import type { Platform } from "@provenancetracker/core/catalog/paths.ts";

export interface DialogProgram {
	file: string;
	args: string[];
}

/** The words the dialog shows above the folders. */
export const DIALOG_PROMPT = "Choose the project folder";

// Windows: PowerShell 7 first, whose dialog is the current Explorer one;
// Windows PowerShell 5.1, on every Windows, shows the older folder tree. The
// dialog has an owner kept on top, or it can open behind the browser. Output
// is UTF-8 so a folder named in any script comes back as it is.
const WINDOWS_SCRIPT = [
	"[Console]::OutputEncoding = [Text.Encoding]::UTF8",
	"Add-Type -AssemblyName System.Windows.Forms",
	"$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }",
	"$d = New-Object System.Windows.Forms.FolderBrowserDialog",
	`$d.Description = '${DIALOG_PROMPT.replaceAll("'", "''")}'`,
	"$d.ShowNewFolderButton = $true",
	"if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $d.SelectedPath }",
	"$owner.Dispose()",
].join("; ");

/** The programs that can show the dialog here, in the order to try them. */
export function folderDialogPrograms(platform: Platform): DialogProgram[] {
	if (platform === "win32") {
		const args = ["-NoProfile", "-NonInteractive", "-STA", "-Command"];
		return [
			{ file: "pwsh.exe", args: [...args, WINDOWS_SCRIPT] },
			{ file: "powershell.exe", args: [...args, WINDOWS_SCRIPT] },
		];
	}
	if (platform === "darwin")
		return [
			{
				file: "osascript",
				args: [
					"-e",
					`POSIX path of (choose folder with prompt "${DIALOG_PROMPT}")`,
				],
			},
		];
	return [
		{
			file: "zenity",
			args: ["--file-selection", "--directory", `--title=${DIALOG_PROMPT}`],
		},
		{
			file: "kdialog",
			args: ["--getexistingdirectory", ".", "--title", DIALOG_PROMPT],
		},
	];
}

/**
 * The folder a dialog program printed, or null when nothing was picked. One
 * line, without its line ending; macOS ends a folder with "/", which is
 * dropped unless the folder is the root.
 */
export function folderFromOutput(stdout: string): string | null {
	const line = stdout.split(/\r?\n/).find((l) => l.trim()) ?? "";
	const folder = line.trim();
	if (!folder) return null;
	return folder.length > 1 && folder.endsWith("/")
		? folder.slice(0, -1)
		: folder;
}

export interface Ran {
	/** null when the program is not on this machine. */
	code: number | null;
	stdout: string;
}

/** Runs one program and says how it ended; never throws for a non-zero exit. */
export type RunProgram = (p: DialogProgram) => Promise<Ran>;

/** Long enough for anyone looking for a folder; a dialog left open is closed after it. */
const WAIT_MS = 15 * 60 * 1000;

const runHere: RunProgram = (p) =>
	new Promise((resolve) => {
		execFile(
			p.file,
			p.args,
			{ timeout: WAIT_MS, encoding: "utf8" },
			(err, stdout) => {
				const code: unknown = err?.code;
				if (code === "ENOENT") resolve({ code: null, stdout: "" });
				else
					resolve({
						code: err ? (typeof code === "number" ? code : 1) : 0,
						stdout: String(stdout ?? ""),
					});
			},
		);
	});

/**
 * Shows the folder dialog and answers with the folder picked, or null when
 * the dialog was closed without one. Throws when this machine has no program
 * that can show it.
 */
export async function chooseFolder(
	platform: Platform,
	run: RunProgram = runHere,
): Promise<string | null> {
	for (const program of folderDialogPrograms(platform)) {
		const ran = await run(program);
		if (ran.code === null) continue;
		// Closed without a folder (Cancel, Escape): every program exits
		// non-zero or prints nothing.
		return ran.code === 0 ? folderFromOutput(ran.stdout) : null;
	}
	throw new Error(
		"This machine has no folder dialog the tracker can open. Paste the folder's path instead.",
	);
}
