// The order "Add a finished edit" offers the project's files in. An export
// from an editor is most likely the newest video, so videos come first, then
// sound, then the rest, the newest first in each. Pure, so it is tested
// without a page.

import type { AssetSummary } from "../api.ts";
import { mediaKind } from "../labels.ts";

const ORDER = { video: 0, audio: 1, image: 2 } as const;

export function pickOrder(list: AssetSummary[]): AssetSummary[] {
	const rank = (a: AssetSummary) => {
		const k = mediaKind(a.file?.path);
		return k ? ORDER[k] : 3;
	};
	return [...list].sort((a, b) => rank(a) - rank(b) || b.id - a.id);
}
