// provenancetracker.org (D107, D108): the demo film's public record in the
// public viewer, as public-viewer/README.md "Put it on a page" says. The
// record is served from this site; the film plays from YouTube. site.css
// lays the viewer out, so the viewer does not size the video itself.
import { mountViewer } from "/provenance/src/viewer.js";

const film = document.getElementById("film");
const viewer = await mountViewer(film, {
	exportUrl: "/record/tracker-demo-v3.signed.v2.provenance.json",
	video: { youtubeId: "8-OaLG7damE" },
	theme: "light",
	themeToggle: false,
	fit: false,
	signatureFold: {
		label: "Signature, and how to check it",
		beside: "Signed with a development certificate; signer not verified.",
		notes: document.getElementById("signature-notes").content,
	},
});

// The page's note about YouTube, in the viewer's card, under the timeline and
// "Follow along as it plays"; not when the record failed to load.
if (viewer)
	film
		.querySelector(".ptv-timeline")
		.after(document.getElementById("film-caption").content);
