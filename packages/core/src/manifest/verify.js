// Pure: turn c2patool's read-back report into a status a person can read.
//
// c2patool prints the manifest store plus `validation_results`: successes,
// informational codes and failures for the active manifest, and per-ingredient
// deltas. The tracker's statuses:
//
//   valid                every check passed and the reader said the issuer is
//                        on a trust list (signingCredential.trusted)
//   unrecognised_issuer  every check passed except trust: the reader said the
//                        certificate is not on a list it knows (a dev
//                        certificate, or no trust list configured). The
//                        signature and the content hash still verified.
//   hash_mismatch        the content does not match what was signed: the file
//                        changed, or this reader cannot check that hash format
//   invalid              any other failure, or a report that says neither
//                        "trusted" nor "untrusted": nothing checked it (D67)
//   absent               no credentials in the file
//
// A dev-certificate signature is expected to read as unrecognised_issuer.

const UNTRUSTED = "signingCredential.untrusted";
const TRUSTED = "signingCredential.trusted";
// The tracker's own finding, in the form of a reader's: the report says
// neither that the signer is trusted nor that it is not, so nothing checked
// the signature (a report with no results, or one cut short).
export const UNCHECKED = {
	code: "provenancetracker.signature.unchecked",
	explanation:
		"The reader gave no verdict on the signing certificate, so the signature could not be checked",
};
const HASH_MATCH =
	/^assertion\.(dataHash|bmffHash|boxesHash|collectionHash)\.match$/;
const HASH_MISMATCH =
	/^assertion\.(dataHash|bmffHash|boxesHash|collectionHash)\.mismatch$/;

// A sound signature says the file is unchanged and which certificate signed
// it; "signer not verified" when no list vouches for that certificate (D106).
export const STATUS_LABELS = {
	valid: "Unchanged since signing, signer on the C2PA trust list",
	unrecognised_issuer: "Unchanged since signing, signer not verified",
	hash_mismatch: "Content does not match the signature",
	invalid: "Invalid",
	absent: "No Content Credentials",
};

// The same, when the reader did not say the content matched: "unchanged" is
// something a reader says, never the absence of a complaint.
const CONTENT_UNCHECKED_LABELS = {
	valid: "Signature valid, content not checked, signer on the C2PA trust list",
	unrecognised_issuer:
		"Signature valid, content not checked, signer not verified",
};

/**
 * A status in words. A sound status reads "unchanged since signing" only
 * when the reader said the content matched what was signed.
 * @param {string} status          valid, unrecognised_issuer, hash_mismatch, invalid or absent
 * @param {boolean} contentMatches whether the reader reported a content hash match
 */
export function statusLabel(status, contentMatches) {
	if (!contentMatches && Object.hasOwn(CONTENT_UNCHECKED_LABELS, status))
		return CONTENT_UNCHECKED_LABELS[status];
	return Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : status;
}

/**
 * What a signature shows and what it does not, said wherever one is
 * described (D106). The public viewer keeps its own copy (it imports
 * nothing); a test holds the two to the same words.
 */
export const SIGNATURE_SHOWS =
	"A signature shows that the file has not changed since it was signed, and which certificate signed it. It does not show that what the file says is true.";

const codes = (list) =>
	(list || []).map((f) => ({ code: f.code, explanation: f.explanation || "" }));

/**
 * @param {object|null} report  parsed c2patool JSON, or null when the file has none
 * @returns {{ status: string, label: string, failures: Array, hashVerified: boolean,
 *   untrusted: boolean, signer: object|null, timestamped: boolean, manifests: number,
 *   ingredients: Array<{ label, title, relationship, credentials, problems }> }}
 */
export function interpretReport(report) {
	if (!report || !report.active_manifest || !report.manifests) {
		return {
			status: "absent",
			label: STATUS_LABELS.absent,
			failures: [],
			hashVerified: false,
			untrusted: false,
			signer: null,
			timestamped: false,
			manifests: 0,
			ingredients: [],
			claim: "absent",
		};
	}
	const active = report.manifests[report.active_manifest] || {};
	const results = report.validation_results?.activeManifest || {};
	// Older reports carry only `validation_status`, which lists failures.
	// The creator's identity (cawg.*) is read on its own (identity.ts, D55):
	// an identity issuer not trusted here, or even a forged identity, says
	// nothing about the claim's signature or the file's integrity.
	const failures = codes(results.failure || report.validation_status).filter(
		(f) => !f.code.startsWith("cawg."),
	);
	const successes = codes(results.success);
	const untrusted = failures.some((f) => f.code === UNTRUSTED);
	// Trusted is something a reader says, never the absence of a complaint
	// (D67): a report with no results at all must not read as trusted.
	const trusted = !untrusted && successes.some((s) => s.code === TRUSTED);
	// Neither said: the signature was not checked, which is not a pass.
	if (!trusted && !untrusted) failures.push(UNCHECKED);
	const blocking = failures.filter((f) => f.code !== UNTRUSTED);

	let status;
	if (blocking.some((f) => HASH_MISMATCH.test(f.code)))
		status = "hash_mismatch";
	else if (blocking.length) status = "invalid";
	else status = trusted ? "valid" : "unrecognised_issuer";
	// The claim signature on its own, apart from whether the content still
	// matches it (export format 2 shows the two as separate results, D57).
	const claim = blocking.some((f) => !HASH_MISMATCH.test(f.code))
		? "invalid"
		: trusted
			? "trusted"
			: "unrecognised_issuer";

	const deltas = new Map();
	for (const d of report.validation_results?.ingredientDeltas || []) {
		const label = String(d.ingredientAssertionURI || "")
			.split("/")
			.pop();
		deltas.set(
			label,
			codes(d.validationDeltas?.failure).filter((f) => f.code !== UNTRUSTED),
		);
	}
	// An ingredient's problems are what was recorded about it when it was
	// signed in, plus what a reader now finds different (the deltas). The C2PA
	// library records its own findings (D53), so an ElevenLabs track's EKU
	// problem sits in the record; c2patool recorded an older, laxer reading, so
	// the library reports the same problem as a delta. Both are the
	// ingredient's, and an unrecognised signer is not a problem here either.
	const ingredients = (active.ingredients || []).map((i) => {
		const recorded = codes(
			i.validation_results?.activeManifest?.failure,
		).filter((f) => f.code !== UNTRUSTED);
		const seen = new Set();
		const problems = [...recorded, ...(deltas.get(i.label) || [])].filter(
			(p) => !seen.has(p.code) && seen.add(p.code),
		);
		return {
			label: i.label || "",
			title: i.title || "",
			relationship: i.relationship || "componentOf",
			credentials: i.active_manifest ? "present" : "none",
			problems,
		};
	});

	const si = active.signature_info || null;
	const hashVerified = successes.some((s) => HASH_MATCH.test(s.code));
	return {
		status,
		label: statusLabel(status, hashVerified),
		failures,
		hashVerified,
		untrusted,
		signer: si
			? {
					issuer: si.issuer || "",
					commonName: si.common_name || "",
					time: si.time || null,
					alg: si.alg || "",
				}
			: null,
		timestamped: !!si?.time,
		manifests: Object.keys(report.manifests).length,
		ingredients,
		claim,
	};
}

const TIME_STAMP = /^timeStamp\./;

/**
 * The time stamp on the active manifest's signature, or null without one:
 * when, who issued it (as the reader names the authority in its message,
 * "timestamp cert untrusted: <name>"), and whether that authority is on the
 * C2PA time-stamp list (true, false, or null when the reader does not say).
 * An untrusted time stamp says the authority is not on the list, not that
 * the time is wrong.
 */
export function readTimeStamp(report) {
	if (!report?.active_manifest || !report.manifests) return null;
	const time = report.manifests[report.active_manifest]?.signature_info?.time;
	const r = report.validation_results?.activeManifest || {};
	const all = ["success", "informational", "failure"].flatMap((k) =>
		codes(r[k]).filter((c) => TIME_STAMP.test(c.code)),
	);
	if (!time && all.length === 0) return null;
	const has = (code) => all.some((c) => c.code === code);
	const named = all
		.map((c) => /:\s*(.+)$/.exec(c.explanation)?.[1]?.trim())
		.find(Boolean);
	return {
		time: time || null,
		authority: named || "",
		trusted: has("timeStamp.trusted")
			? true
			: has("timeStamp.untrusted")
				? false
				: null,
	};
}
