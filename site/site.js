// provenancetracker.org (D107): the demo film's public record in the public
// viewer, as public-viewer/README.md "Put it on a page" says. The record is
// served from this site; the film plays from YouTube.
import { mountViewer } from "/provenance/src/viewer.js";

const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;

mountViewer(document.getElementById("film"), {
	exportUrl: "/record/tracker-demo-v3.signed.v2.provenance.json",
	video: { youtubeId: "8-OaLG7damE" },
	theme: dark ? "dark" : "light",
});
