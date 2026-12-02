// Run a Node program, and start it again when its code is edited: what
// `npm run server:dev` runs, in place of `node --watch`.
//
// Why not `node --watch`: it restarts on any change notification for a file
// the program has loaded, and on Windows a new last-access time is one. With
// last-access updates on (Windows' default on most drives), the first time
// the server loaded a module it had not needed yet, last read over an hour
// before (the C2PA library, on the first "Read files" of the day), reading it
// restarted the server, and the job running in it went too. Here a file
// counts as edited only when its size or modification time has changed.

import { spawn } from "node:child_process";
import { readdirSync, statSync, watch } from "node:fs";
import path from "node:path";

/** The files whose edits restart the program: its code and JSON. */
export const WATCHED = /\.(?:[cm]?[jt]s|tsx|json)$/;

/** A file's modification time and size, or null when it is gone or not a file. */
export function signature(file) {
	try {
		const s = statSync(file);
		return s.isFile() ? `${s.mtimeMs}:${s.size}` : null;
	} catch {
		return null;
	}
}

/** Every watched file under these folders, with its signature. */
export function snapshot(roots) {
	const seen = new Map();
	for (const root of roots)
		for (const entry of readdirSync(root, {
			recursive: true,
			withFileTypes: true,
		})) {
			if (!entry.isFile() || !WATCHED.test(entry.name)) continue;
			const file = path.join(entry.parentPath, entry.name);
			seen.set(file, signature(file));
		}
	return seen;
}

/**
 * Whether a change notification for `file` is an edit, given its signature
 * now: a new file, a deleted one, or a new size or modification time. Reading
 * a file changes neither. Records what it saw, so one edit counts once.
 */
export function isEdit(seen, file, now) {
	if (!WATCHED.test(file)) return false;
	const before = seen.has(file) ? seen.get(file) : null;
	if (before === now) return false;
	if (now === null) seen.delete(file);
	else seen.set(file, now);
	return true;
}

/**
 * Run `node <args>` and restart it when a watched file under `roots` is
 * edited. If it stops on its own, it waits for an edit. Returns `stop`, which
 * ends the watching and the program.
 */
export function runWatched({
	roots,
	args,
	stdio = "inherit",
	log = (line) => console.log(line),
	onStart = () => {},
	delay = 100,
}) {
	const seen = snapshot(roots);
	let child = null;
	let restarting = false;
	let stopping = false;
	let timer = null;

	const start = () => {
		const me = spawn(process.execPath, args, { stdio });
		child = me;
		me.on("exit", (code, signal) => {
			if (child === me) child = null;
			if (stopping) return;
			if (restarting) {
				restarting = false;
				start();
			} else
				log(
					`Stopped (${signal ?? `exit code ${code}`}). Waiting for an edit to start again.`,
				);
		});
		onStart(me);
	};

	const restart = (file) => {
		log(`Restarting: ${path.relative(process.cwd(), file)} was edited`);
		if (child) {
			restarting = true;
			child.kill();
		} else start();
	};

	const changed = (root, name) => {
		let file;
		if (name) {
			file = path.join(root, name);
			if (!isEdit(seen, file, signature(file))) return;
		} else {
			// The system could not say which file: compare them all.
			const now = snapshot([root]);
			for (const [f, sig] of now) if (isEdit(seen, f, sig)) file = f;
			for (const f of [...seen.keys()])
				if (
					f.startsWith(root + path.sep) &&
					!now.has(f) &&
					isEdit(seen, f, null)
				)
					file = f;
			if (!file) return;
		}
		clearTimeout(timer);
		timer = setTimeout(() => restart(file), delay);
	};

	const watchers = roots.map((root) =>
		watch(root, { recursive: true }, (_event, name) =>
			changed(root, name ? String(name) : null),
		),
	);
	start();

	return {
		/** Stop watching, end the program, and resolve once it has exited. */
		stop() {
			stopping = true;
			clearTimeout(timer);
			for (const w of watchers) w.close();
			const running = child;
			if (!running) return Promise.resolve();
			return new Promise((resolve) => {
				running.once("exit", () => resolve());
				running.kill();
			});
		},
	};
}
