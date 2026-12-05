// The Assets page's Show choice: which files the list shows, by what is left
// to do with them. It lives in the address, as the page's other filters do.
// Pure, so it is tested without a page.
//
// "Need a source type" is class=unknown, an origin of its own, so choosing it
// clears an origin chip and choosing a chip clears it. "Not confirmed yet" is
// unconfirmed=1: files whose source type is only proposed, which an origin
// chip narrows (the not-confirmed-yet Generative AI files, say).

export type Show = "all" | "need" | "unconfirmed";

export const SHOW_OPTIONS: Array<{ value: Show; label: string }> = [
	{ value: "all", label: "All files" },
	{ value: "need", label: "Need a source type" },
	{ value: "unconfirmed", label: "Not confirmed yet" },
];

/** What the address shows. */
export function showOf(params: URLSearchParams): Show {
	if (params.get("class") === "unknown") return "need";
	if (params.get("unconfirmed") === "1") return "unconfirmed";
	return "all";
}

/** The address for a choice of Show, keeping the filters that still make sense with it. */
export function withShow(params: URLSearchParams, show: Show): URLSearchParams {
	const next = new URLSearchParams(params);
	next.delete("unconfirmed");
	if (next.get("class") === "unknown") next.delete("class");
	if (show === "need") {
		next.delete("position");
		next.set("class", "unknown");
	} else if (show === "unconfirmed") next.set("unconfirmed", "1");
	next.delete("offset");
	return next;
}

const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

/** What a change to the selected files did, said once the bar has gone. */
export function bulkDone(changed: number, confirmOnly: boolean): string {
	if (confirmOnly)
		return changed
			? `Confirmed the source type of ${files(changed)}.`
			: "Those source types were confirmed already.";
	return changed ? `Changed ${files(changed)}.` : "Nothing needed changing.";
}
