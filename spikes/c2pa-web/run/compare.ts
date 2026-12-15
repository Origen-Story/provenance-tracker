// Item 1: the browser's reading of each file against the app's, field by
// field. node run/compare.ts <browser> <name>…
import { readFileSync } from "node:fs";
import path from "node:path";
import { RESULTS } from "./work.ts";

const [browser, ...names] = process.argv.slice(2);
const load = (name: string) =>
	JSON.parse(readFileSync(path.join(RESULTS, `${name}.json`), "utf8"));

type Diff = { at: string; native: unknown; web: unknown };
function compare(native: unknown, web: unknown, at = ""): Diff[] {
	if (native === web) return [];
	if (
		typeof native !== "object" ||
		typeof web !== "object" ||
		!native ||
		!web ||
		Array.isArray(native) !== Array.isArray(web)
	)
		return [{ at, native, web }];
	const a = native as Record<string, unknown>;
	const b = web as Record<string, unknown>;
	return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
		compare(a[k], b[k], `${at}/${k}`),
	);
}
const count = (v: unknown): number =>
	v && typeof v === "object"
		? Object.values(v).reduce((n: number, x) => n + count(x), 0)
		: 1;
const short = (v: unknown) => {
	const s = v === undefined ? "(missing)" : JSON.stringify(v);
	return s.length > 110 ? `${s.slice(0, 110)}…` : s;
};

for (const name of names) {
	const native = load(`native-${name}`).store;
	const web = load(`${browser}-read-${name}`).value;
	console.log(
		`\n== ${name}: native ${native?.validation_state}, web ${web.json?.validation_state}; ${count(native)} values`,
	);
	for (const way of ["json", "store"]) {
		const diffs = compare(native, web[way]);
		const shape = new Map<string, Diff[]>();
		for (const d of diffs) {
			const key = d.at
				.replace(/\/(urn[^/]+|[a-z]+:urn[^/]+)/g, "/<manifest>")
				.replace(/\/\d+/g, "/#");
			shape.set(key, [...(shape.get(key) ?? []), d]);
		}
		console.log(
			` ${way === "json" ? "json()" : "manifestStore()"}: ${diffs.length} differences`,
		);
		for (const [key, list] of [...shape].slice(0, 25))
			console.log(
				`   ${key} ×${list.length}: ${short(list[0].native)} | ${short(list[0].web)}`,
			);
	}
}
