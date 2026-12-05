// The catalog API (/api) over real HTTP: the app the server runs, on a
// port of its own, with a throwaway machine and project folders.

import { afterEach, describe, expect, it } from "vitest";
import { request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { editRow } from "@provenancetracker/core/catalog/edit.ts";
import { startRun } from "@provenancetracker/core/catalog/runs.ts";
import type { Machine } from "@provenancetracker/core-node/machine.ts";
import {
	catalogPathOf,
	createProject,
	openProject,
} from "@provenancetracker/core-node/project.ts";
import { addRoot } from "@provenancetracker/core-node/roots.ts";
import { scanProject } from "@provenancetracker/core-node/scan.ts";
import {
	readSettings,
	updateSettings,
} from "@provenancetracker/core-node/settings.ts";
import { createApp } from "../../../src/server/app.ts";
import { JobRunner } from "../../../src/server/api/jobs.ts";
import { expectSoundCatalogs } from "../../../packages/core-node/test/helpers/verify-catalogs.ts";

const ME = { kind: "person" as const, name: "Test Person" };
const temps: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
	for (const s of servers.splice(0)) await new Promise((r) => s.close(r));
	try {
		// Every catalog a test left behind is held to its own rules.
		expectSoundCatalogs(temps);
	} finally {
		for (const d of temps.splice(0))
			rmSync(d, { recursive: true, force: true });
	}
});

function tempDir(): string {
	const dir = realpathSync.native(mkdtempSync(path.join(tmpdir(), "pt-api-")));
	temps.push(dir);
	return dir;
}

function machineIn(dir: string): Machine {
	const home = path.join(dir, "home");
	mkdirSync(home, { recursive: true });
	return {
		platform: process.platform,
		env: {},
		home,
		settingsPath: path.join(dir, "settings.json"),
	};
}

/** A project with one root inside it holding two files, scanned. */
async function demoProject(machine: Machine, dir: string, name = "Demo") {
	const folder = path.join(dir, name);
	const media = path.join(folder, "media");
	mkdirSync(media, { recursive: true });
	writeFileSync(path.join(media, "interview_peña.wav"), "sound");
	writeFileSync(path.join(media, "still.png"), "picture");
	const { projectId } = createProject(folder, { name, machine });
	const project = openProject(folder, { machine });
	try {
		addRoot(project, machine, { name: "media", folder: media, actor: ME });
		await scanProject(project, machine);
		editRow(
			project.db,
			"assets",
			1,
			{ title: "Entrevista con la Señora Peña", kind: "produced" },
			{ actor: ME },
		);
	} finally {
		project.db.close();
	}
	return { projectId, folder };
}

async function serve(machine: Machine) {
	const server = createApp({ env: {}, machine }).listen(0, "127.0.0.1");
	servers.push(server);
	await new Promise((r) => server.once("listening", r));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	const call = async (method: string, url: string, body?: unknown) => {
		const res = await fetch(base + url, {
			method,
			headers: body ? { "content-type": "application/json" } : {},
			body: body ? JSON.stringify(body) : undefined,
		});
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response bodies are read loosely; each test says what it expects
		const json = (await res.json()) as Record<string, any>;
		return { status: res.status, body: json };
	};
	return {
		server,
		base,
		get: (url: string) => call("GET", url),
		post: (url: string, body?: unknown) => call("POST", url, body),
		patch: (url: string, body?: unknown) => call("PATCH", url, body),
		put: (url: string, body?: unknown) => call("PUT", url, body),
		delete: (url: string) => call("DELETE", url),
	};
}

describe("the catalog API", () => {
	it("lists this machine's projects and opens one", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId, folder } = await demoProject(m, dir);
		const api = await serve(m);

		expect((await api.get("/api/projects")).body).toEqual({
			projects: [
				{
					projectId,
					folder,
					name: "Demo",
					status: "ok",
					// Nothing is placed on the spectrum until it is classified.
					counts: {
						sources: 2,
						outputs: 0,
						byOrigin: {
							captured: 0,
							digital: 0,
							assisted: 0,
							hybrid: 0,
							synthetic: 0,
							unknown: 2,
						},
					},
				},
			],
		});
		const p = await api.get(`/api/projects/${projectId}`);
		expect(p.status).toBe(200);
		expect(p.body).toMatchObject({
			projectId,
			name: "Demo",
			folder,
			roots: [
				{
					name: "media",
					inProject: true,
					status: "ok",
					folder: path.join(folder, "media"),
				},
			],
			counts: { assets: 2, byKind: { produced: 1, unsorted: 1 }, unsorted: 1 },
		});
	});

	it("lists, filters and searches assets, and gives one asset's whole record", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId } = await demoProject(m, dir);
		const api = await serve(m);
		const base = `/api/projects/${projectId}`;

		const all = await api.get(`${base}/assets`);
		expect(all.body.total).toBe(2);
		expect(
			all.body.assets.map((a: { displayTitle: string }) => a.displayTitle),
		).toEqual(["Entrevista con la Señora Peña", "still.png"]);
		expect(
			(await api.get(`${base}/assets?kind=unsorted`)).body.assets.map(
				(a: { id: number }) => a.id,
			),
		).toEqual([2]);
		expect(
			(await api.get(`${base}/assets?q=pena`)).body.assets.map(
				(a: { id: number }) => a.id,
			),
		).toEqual([1]);
		expect(
			(await api.get(`${base}/assets?q=still`)).body.assets.map(
				(a: { id: number }) => a.id,
			),
		).toEqual([2]);
		// Unknown query fields are ignored, never passed on.
		expect(
			(await api.get(`${base}/assets?sql=1&limit=1`)).body.assets,
		).toHaveLength(1);

		const one = await api.get(`${base}/assets/1`);
		expect(one.status).toBe(200);
		expect(one.body.fields).toMatchObject({
			kind: "produced",
			title: "Entrevista con la Señora Peña",
		});
		expect(one.body.contents[0].places).toEqual([
			{ root: "media", path: "interview_peña.wav", live: true },
		]);
		// One edit set the title and the kind; both are in the history, under the person.
		expect(
			one.body.history.find((h: { field: string }) => h.field === "title"),
		).toMatchObject({
			newValue: "Entrevista con la Señora Peña",
			actor: "Test Person",
			actorKind: "person",
		});
	});

	it("answers in JSON with the right status when something is not there", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId, folder } = await demoProject(m, dir);
		const api = await serve(m);

		expect(await api.get(`/api/projects/${projectId}/assets/99`)).toEqual({
			status: 404,
			body: { error: "There is no such asset" },
		});
		expect(
			(await api.get(`/api/projects/${projectId}/assets/abc`)).status,
		).toBe(404);
		expect(
			(await api.get(`/api/projects/${projectId}/observations/99`)).status,
		).toBe(404);
		expect((await api.get("/api/projects/not-a-project")).status).toBe(404);
		const unknown = await api.get(
			"/api/projects/00000000-0000-4000-8000-000000000000",
		);
		expect(unknown.status).toBe(404);
		expect(unknown.body.error).toMatch(/does not know that project/);

		// The folder now holds another project's catalog.
		const other = await demoProject(m, dir, "Other");
		updateSettings(m.settingsPath, (s) => {
			s.projects[projectId].folder = other.folder;
		});
		const moved = await api.get(`/api/projects/${projectId}`);
		expect(moved.status).toBe(409);
		expect(moved.body.error).toMatch(/now holds another project \(Other\)/);
		expect(
			(await api.get("/api/projects")).body.projects.find(
				(p: { projectId: string }) => p.projectId === projectId,
			),
		).toMatchObject({
			status: "another project",
		});
		expect(folder).not.toBe(other.folder);
	});

	it("opens a project folder this machine did not know, and says why one cannot be opened", async () => {
		const dir = tempDir();
		const elsewhere = machineIn(path.join(dir, "elsewhere"));
		const { projectId, folder } = await demoProject(elsewhere, dir);
		const m = machineIn(dir);
		const api = await serve(m);

		expect((await api.get("/api/projects")).body.projects).toEqual([]);
		const opened = await api.post("/api/projects/open", { folder });
		expect(opened).toEqual({
			status: 200,
			body: { projectId, name: "Demo", folder, upgraded: null },
		});
		expect(
			(await api.get("/api/projects")).body.projects.map(
				(p: { projectId: string }) => p.projectId,
			),
		).toEqual([projectId]);

		expect((await api.post("/api/projects/open", {})).status).toBe(400);
		const missing = await api.post("/api/projects/open", {
			folder: path.join(dir, "nothing here"),
		});
		expect(missing.status).toBe(409);
		expect(missing.body.error).toMatch(
			/^There is no catalog in .* use "Make a new project".$/,
		);
	});

	it("asks before opening a second copy of a project this machine already has, and opens it when told to (D68)", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId, folder } = await demoProject(m, dir);
		const api = await serve(m);
		const copy = path.join(dir, "Demo copy");
		cpSync(folder, copy, { recursive: true });

		const asked = await api.post("/api/projects/open", { folder: copy });
		expect(asked.status).toBe(409);
		expect(asked.body.error).toMatch(
			/a project this machine already has at .* Nothing was changed\.$/,
		);
		// Where it is now, so the page can say what would move.
		expect(asked.body.elsewhere).toEqual({ folder });
		const where = async () =>
			(await api.get("/api/projects")).body.projects.find(
				(p: { projectId: string }) => p.projectId === projectId,
			).folder;
		expect(await where()).toBe(folder);

		expect(
			(await api.post("/api/projects/open", { folder: copy, take_over: "yes" }))
				.status,
		).toBe(400);
		expect(
			(await api.post("/api/projects/open", { folder: copy, force: true }))
				.status,
		).toBe(400);
		const taken = await api.post("/api/projects/open", {
			folder: copy,
			take_over: true,
		});
		expect(taken.status).toBe(200);
		expect(taken.body.projectId).toBe(projectId);
		expect(await where()).toBe(taken.body.folder);
	});

	it("makes a new project in a folder, and refuses one without a name, an unknown field, or a folder that already has one", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const api = await serve(m);
		const folder = path.join(dir, "Fresh");

		const made = await api.post("/api/projects", {
			fields: { folder, name: " Fresh " },
		});
		expect(made.status).toBe(201);
		expect(made.body).toMatchObject({ name: "Fresh", folder });
		expect(
			existsSync(path.join(folder, ".provenancetracker", "catalog.sqlite")),
		).toBe(true);
		const summary = await api.get(`/api/projects/${made.body.projectId}`);
		expect(summary.body).toMatchObject({
			name: "Fresh",
			roots: [],
			counts: { assets: 0 },
		});
		expect((await api.get("/api/projects")).body.projects).toMatchObject([
			{ projectId: made.body.projectId, status: "ok" },
		]);

		expect(
			(
				await api.post("/api/projects", {
					fields: { folder: path.join(dir, "x") },
				})
			).status,
		).toBe(400);
		expect(
			(
				await api.post("/api/projects", {
					fields: { folder, name: "A", owner: "x" },
				})
			).status,
		).toBe(400);
		const again = await api.post("/api/projects", {
			fields: { folder, name: "Again" },
		});
		expect(again.status).toBe(409);
		expect((await api.get("/api/projects")).body.projects).toHaveLength(1);
	});

	it("refuses requests that do not come from this machine's own pages", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { server } = await serve(m);
		const port = (server.address() as AddressInfo).port;
		const raw = (headers: Record<string, string>) =>
			new Promise<number>((resolve, reject) => {
				const req = httpRequest(
					{ host: "127.0.0.1", port, path: "/api/projects", headers },
					(res) => {
						res.resume();
						resolve(res.statusCode ?? 0);
					},
				);
				req.on("error", reject);
				req.end();
			});
		expect(await raw({ host: "example.com" })).toBe(403);
		expect(
			await raw({ host: `127.0.0.1:${port}`, origin: "https://example.com" }),
		).toBe(403);
		expect(await raw({ host: `127.0.0.1:${port}` })).toBe(200);
	});
});

describe("editing through the catalog API", () => {
	async function editable() {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId } = await demoProject(m, dir);
		updateSettings(m.settingsPath, (s) => {
			s.person = "Settings Person";
		});
		const api = await serve(m);
		return { m, api, base: `/api/projects/${projectId}` };
	}

	it("sets a kind and a source type on several assets at once, or on none", async () => {
		const { api, base } = await editable();
		const r = await api.post(`${base}/assets/bulk`, {
			ids: [1, 2],
			fields: { kind: "archival", origin_class: "print" },
			note: "the box of prints",
		});
		expect(r.status).toBe(200);
		expect(Object.keys(r.body.changed)).toEqual(["1", "2"]);
		const list = await api.get(`${base}/assets?sources=1&position=captured`);
		expect(list.body.assets.map((a: { id: number }) => a.id)).toEqual([1, 2]);
		expect(list.body.byPosition.captured).toBe(2);

		// One the edit cannot reach stops it: nothing changes.
		const refused = await api.post(`${base}/assets/bulk`, {
			ids: [1, 99],
			fields: { kind: "generated" },
		});
		expect(refused.status).toBe(404);
		const one = await api.get(`${base}/assets/1`);
		expect(one.body.fields.kind).toBe("archival");
		for (const body of [
			{ fields: { kind: "archival" } },
			{ ids: [1], fields: { title: "x" } },
			{ ids: "1", fields: { kind: "archival" } },
		])
			expect(
				(await api.post(`${base}/assets/bulk`, body)).status,
				JSON.stringify(body),
			).toBe(400);
	});

	it("confirms the selected assets' source types as they are, under the person's name", async () => {
		const { api, base } = await editable();
		for (const id of [1, 2])
			await api.patch(`${base}/assets/${id}`, {
				fields: { origin_class_confirmed: false },
			});
		const before = await api.get(`${base}/assets/1`);
		const r = await api.post(`${base}/assets/bulk`, {
			ids: [1, 2],
			fields: { origin_class_confirmed: true },
		});
		expect(r.status).toBe(200);
		expect(r.body.changed).toEqual({
			1: ["origin_class_confirmed"],
			2: ["origin_class_confirmed"],
		});
		const after = await api.get(`${base}/assets/1`);
		expect(after.body.fields.origin_class_confirmed).toBeTruthy();
		expect(after.body.fields.origin_class).toBe(
			before.body.fields.origin_class,
		);
	});

	it("lists and counts the source types not confirmed yet, the quick path to confirming them", async () => {
		const { api, base } = await editable();
		const unconfirmed = async () =>
			(await api.get(`${base}/assets?sources=1&unconfirmed=1`)).body.assets.map(
				(a: { id: number }) => a.id,
			);
		const counts = async () => {
			const { needSourceType, notConfirmed } = (await api.get(base)).body
				.counts;
			return { needSourceType, notConfirmed };
		};
		// The scan could say nothing about these two files: they need a source type.
		expect(await unconfirmed()).toEqual([]);
		expect(await counts()).toEqual({ needSourceType: 2, notConfirmed: 0 });

		for (const id of [1, 2])
			await api.patch(`${base}/assets/${id}`, {
				fields: {
					origin_class: "digitalCapture",
					origin_class_confirmed: false,
				},
			});
		expect(await unconfirmed()).toEqual([1, 2]);
		expect(await counts()).toEqual({ needSourceType: 0, notConfirmed: 2 });
		// Only "1" or "true" turns it on; anything else is no filter.
		expect(
			(await api.get(`${base}/assets?sources=1&unconfirmed=yes`)).body.total,
		).toBe(2);

		// One confirmed on its own page, the rest from the list at once.
		const one = await api.patch(`${base}/assets/1`, {
			fields: { origin_class_confirmed: true },
		});
		expect(one.body.changed).toEqual(["origin_class_confirmed"]);
		expect(await unconfirmed()).toEqual([2]);
		await api.post(`${base}/assets/bulk`, {
			ids: await unconfirmed(),
			fields: { origin_class_confirmed: true },
		});
		expect(await unconfirmed()).toEqual([]);
		expect(await counts()).toEqual({ needSourceType: 0, notConfirmed: 0 });
		const history = (await api.get(`${base}/assets/2`)).body.history;
		expect(history[0]).toMatchObject({
			field: "origin_class_confirmed",
			newValue: true,
			actor: "Settings Person",
		});
	});

	it("changes an asset under the name in this machine's settings, never one the request gives", async () => {
		const { api, base } = await editable();
		const r = await api.patch(`${base}/assets/2`, {
			fields: { title: "A still", origin_class: "digitalCreation" },
			note: "from the shoot",
		});
		expect(r.status).toBe(200);
		expect(r.body.changed).toEqual([
			"title",
			"origin_class",
			"origin_class_source",
			"origin_class_confirmed",
		]);
		expect(r.body.asset.fields).toMatchObject({
			title: "A still",
			origin_class: "digitalCreation",
			origin_class_source: "user",
			origin_class_confirmed: true,
		});
		expect(r.body.asset.history[0]).toMatchObject({
			actor: "Settings Person",
			actorKind: "person",
			note: "from the shoot",
		});

		const sneaky = await api.patch(`${base}/assets/2`, {
			fields: { title: "x", actor: "Someone Else" },
		});
		expect(sneaky).toEqual({
			status: 400,
			body: { error: "An asset has no field actor that can be set" },
		});
		expect(
			(await api.patch(`${base}/assets/2`, { fields: ["title"] })).status,
		).toBe(400);
		expect(
			(await api.patch(`${base}/assets/2`, { fields: { kind: "video" } }))
				.status,
		).toBe(400);
		expect(
			(await api.patch(`${base}/assets/99`, { fields: { title: "x" } })).status,
		).toBe(404);
	});

	it("refuses an edit when this machine has no name to record it under", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId } = await demoProject(m, dir);
		const api = await serve(m);
		const r = await api.patch(`/api/projects/${projectId}/assets/1`, {
			fields: { title: "x" },
		});
		expect(r.status).toBe(409);
		expect(r.body.error).toMatch(/Your name on this machine/);

		// The name is this machine's, set from the Projects page.
		expect((await api.get("/api/machine")).body).toMatchObject({
			person: null,
		});
		for (const fields of [
			{ person: "  " },
			{ person: 5 },
			{ person: "Two\nlines" },
			{ person: "x".repeat(201) },
			{ person: "A. Person", projects: {} },
		])
			expect((await api.patch("/api/machine", { fields })).status).toBe(400);
		expect(
			(
				await api.patch("/api/machine", {
					fields: { person: " A. Person " },
				})
			).body,
		).toMatchObject({ person: "A. Person" });
		expect(readSettings(m.settingsPath).person).toBe("A. Person");
		const again = await api.patch(`/api/projects/${projectId}/assets/1`, {
			fields: { title: "x" },
		});
		expect(again.status).toBe(200);
		expect(again.body.asset.history[0]).toMatchObject({
			actorKind: "person",
			actor: "A. Person",
		});
	});

	it("names work a restart cut off, and only work from before this server started", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId, folder } = await demoProject(m, dir);
		const project = openProject(folder, { machine: m });
		try {
			// A read the server's last life started and never finished.
			startRun(project.db, {
				kind: "extract",
				tool: { name: "provenancetracker", version: "0.0.0" },
				now: "2026-12-02T10:41:18.847Z",
			});
		} finally {
			project.db.close();
		}
		const jobs = new JobRunner({ now: "2026-12-02T10:41:20.000Z" });
		const server = createApp({ env: {}, machine: m, catalog: { jobs } }).listen(
			0,
			"127.0.0.1",
		);
		servers.push(server);
		await new Promise((r) => server.once("listening", r));
		const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/projects/${projectId}/unfinished-runs`;
		const res = await fetch(at);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			runs: [
				{
					id: expect.any(Number),
					kind: "extract",
					startedAt: "2026-12-02T10:41:18.847Z",
				},
			],
		});

		// A server started before that run is still running it: nothing to say.
		const earlier = createApp({
			env: {},
			machine: m,
			catalog: { jobs: new JobRunner({ now: "2026-12-02T10:00:00.000Z" }) },
		}).listen(0, "127.0.0.1");
		servers.push(earlier);
		await new Promise((r) => earlier.once("listening", r));
		const again = await fetch(
			`http://127.0.0.1:${(earlier.address() as AddressInfo).port}/api/projects/${projectId}/unfinished-runs`,
		);
		expect(await again.json()).toEqual({ runs: [] });
	});

	it("forgets a project on this machine, leaving its folder, and not while work runs on it", async () => {
		const dir = tempDir();
		const m = machineIn(dir);
		const { projectId, folder } = await demoProject(m, dir);
		const jobs = new JobRunner();
		const server = createApp({ env: {}, machine: m, catalog: { jobs } }).listen(
			0,
			"127.0.0.1",
		);
		servers.push(server);
		await new Promise((r) => server.once("listening", r));
		const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/projects`;
		const forget = (id: string) => fetch(`${at}/${id}`, { method: "DELETE" });

		let finish = () => {};
		const job = jobs.start(
			projectId,
			"scan",
			() => new Promise<void>((r) => (finish = r)),
		);
		const busy = await forget(projectId);
		expect(busy.status).toBe(409);
		expect(((await busy.json()) as { error: string }).error).toMatch(
			/Work is running/,
		);
		finish();
		await jobs.settled(job.id);

		const gone = await forget(projectId);
		expect(gone.status).toBe(200);
		expect(await gone.json()).toEqual({ forgotten: projectId, projects: [] });
		expect(existsSync(catalogPathOf(folder))).toBe(true);
		expect((await fetch(`${at}/${projectId}`)).status).toBe(404);
		expect((await forget(projectId)).status).toBe(404);
		expect((await forget("__proto__")).status).toBe(404);
	});

	it("removes and restores an asset, and edits its credits and generation details", async () => {
		const { api, base } = await editable();
		expect(
			(await api.post(`${base}/assets/2/remove`)).body.asset.fields.removed_at,
		).not.toBeNull();
		expect((await api.get(`${base}/assets`)).body.total).toBe(1);
		expect(
			(await api.get(`${base}/assets?removed=only`)).body.assets.map(
				(x: { id: number }) => x.id,
			),
		).toEqual([2]);
		expect((await api.get(`${base}/assets?removed=1`)).body.total).toBe(2);
		expect(
			(await api.post(`${base}/assets/2/restore`)).body.asset.fields.removed_at,
		).toBeNull();

		const added = await api.post(`${base}/assets/1/credits`, {
			fields: { role: "interviewee", name: "Señora Peña" },
		});
		const credit = added.body.asset.credits[0];
		expect(credit).toMatchObject({
			role: "interviewee",
			name: "Señora Peña",
			stated_by: "Settings Person",
		});
		expect(
			(await api.get(`${base}/assets?q=pena`)).body.assets.map(
				(a: { id: number }) => a.id,
			),
		).toEqual([1]);
		expect(
			(
				await api.patch(`${base}/assets/1/credits/${credit.id}`, {
					fields: { role: "speaker" },
				})
			).body.changed,
		).toEqual(["role"]);
		expect(
			(await api.delete(`${base}/assets/1/credits/${credit.id}`)).body.asset
				.credits,
		).toEqual([]);
		expect(
			(await api.delete(`${base}/assets/1/credits/${credit.id}`)).status,
		).toBe(404);

		const gen = await api.put(`${base}/assets/2/generation`, {
			fields: { platform: "example", prompt: "a still life" },
		});
		expect(gen.body.asset.generation).toMatchObject({
			platform: "example",
			prompt: "a still life",
		});
	});

	it("links and unlinks two assets, and changes the project's settings", async () => {
		const { api, base } = await editable();
		const link = await api.post(`${base}/relationships`, {
			fields: { parent_id: 2, child_id: 1, type: "ingredient" },
		});
		expect(link.status).toBe(200);
		expect(
			(await api.get(`${base}/assets/1`)).body.relationships,
		).toMatchObject([
			{
				id: link.body.id,
				direction: "parent",
				otherAssetId: 2,
				type: "ingredient",
			},
		]);
		expect(
			(
				await api.post(`${base}/relationships`, {
					fields: { parent_id: 1, child_id: 1, type: "ingredient" },
				})
			).status,
		).toBe(400);
		expect(
			(await api.delete(`${base}/relationships/${link.body.id}`)).body,
		).toEqual({ removed: link.body.id });
		expect(
			(await api.delete(`${base}/relationships/${link.body.id}`)).status,
		).toBe(404);

		const s = await api.patch(`${base}/settings`, {
			fields: { description: "An interview", author: "A. Maker" },
		});
		expect(s.body).toMatchObject({
			changed: ["description", "author"],
			settings: {
				description: "An interview",
				author: "A. Maker",
				name: "Demo",
			},
		});
		expect(
			(await api.patch(`${base}/settings`, { fields: { project_id: "x" } }))
				.status,
		).toBe(400);
	});
});

describe("the folder dialog (D90)", () => {
	async function serveWith(
		env: Record<string, string>,
		chooseFolder?: () => Promise<string | null>,
	) {
		const m = machineIn(tempDir());
		const server = createApp({
			env,
			machine: m,
			catalog: chooseFolder ? { chooseFolder } : {},
		}).listen(0, "127.0.0.1");
		servers.push(server);
		await new Promise((r) => server.once("listening", r));
		const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
		return {
			machine: async () =>
				(await (await fetch(`${base}/machine`)).json()) as {
					folderDialog: boolean;
				},
			choose: async () => {
				const res = await fetch(`${base}/machine/choose-folder`, {
					method: "POST",
				});
				return {
					status: res.status,
					body: (await res.json()) as {
						folder?: string | null;
						error?: string;
					},
				};
			},
		};
	}

	it("answers with the folder picked, or null when the dialog is closed, and opens one dialog for two presses", async () => {
		let shown = 0;
		let pick: (f: string | null) => void = () => {};
		const api = await serveWith({}, () => {
			shown++;
			return new Promise((r) => (pick = r));
		});
		expect((await api.machine()).folderDialog).toBe(true);
		const first = api.choose();
		const second = api.choose();
		await new Promise((r) => setTimeout(r, 50));
		pick("D:/Films/New");
		expect(await first).toEqual({
			status: 200,
			body: { folder: "D:/Films/New" },
		});
		expect(await second).toEqual({
			status: 200,
			body: { folder: "D:/Films/New" },
		});
		expect(shown).toBe(1);
		const again = api.choose();
		await new Promise((r) => setTimeout(r, 50));
		pick(null);
		expect((await again).body).toEqual({ folder: null });
		expect(shown).toBe(2);
	});

	it("is not offered when the server listens beyond this machine", async () => {
		let shown = 0;
		const api = await serveWith({ HOST: "0.0.0.0" }, async () => {
			shown++;
			return "C:/x";
		});
		expect((await api.machine()).folderDialog).toBe(false);
		const r = await api.choose();
		expect(r.status).toBe(409);
		expect(r.body.error).toMatch(/Paste the folder's path/);
		expect(shown).toBe(0);
	});

	it("says to paste the path when this machine has no dialog to show", async () => {
		const api = await serveWith({}, async () => {
			throw new Error(
				"This machine has no folder dialog the tracker can open. Paste the folder's path instead.",
			);
		});
		const r = await api.choose();
		expect(r.status).toBe(409);
		expect(r.body.error).toMatch(/Paste the folder's path/);
	});
});
