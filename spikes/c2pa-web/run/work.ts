// Where the spike keeps what must not be in the repository: the built page,
// the test certificate, the list of media files and the results. Set
// SPIKE_WORK to a folder outside the checkout holding media.json:
//   { "media": { "<name>": "<path>" }, "folder": "<path>", "xml": "<path>",
//     "cert": "<chain.pem>", "key": "<pkcs8.pem>" }
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.env.SPIKE_WORK;
if (!root) throw new Error("Set SPIKE_WORK to a folder outside the checkout");
export const WORK = path.resolve(root);
export const SITE = path.join(WORK, "site");
export const RESULTS = path.join(WORK, "results");
mkdirSync(RESULTS, { recursive: true });

export interface Media {
	media: Record<string, string>;
	folder: string;
	xml: string;
	cert: string;
	key: string;
}
export const media = JSON.parse(
	readFileSync(path.join(WORK, "media.json"), "utf8"),
) as Media;

export const save = (name: string, value: unknown) =>
	writeFileSync(
		path.join(RESULTS, `${name}.json`),
		JSON.stringify(value, null, 1),
	);
