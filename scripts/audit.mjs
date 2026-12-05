// `npm run audit`: npm audit at high severity, with an explicit allowlist.
//
// npm audit has no per-advisory ignore. This wrapper runs `npm audit --json`
// and fails on any high or critical advisory that is not listed below with a
// dated reason. Add an entry only when the fix is genuinely out of reach and
// the risk is understood; remove it in the commit that removes the cause.
import { spawnSync } from "node:child_process";

// Each entry: why the advisory does not reach the tracker, and the date it goes.
// (The sharp advisories once allowed here came in only through c2pa-node
// 0.5.26, removed with the old app, D49.)
const ALLOW = {
	// cross-spawn 7.0.6, through ESLint only (development). On Windows, a crafted
	// argument to a batch file could run other commands. ESLint spawns only
	// `npm`, `npx` or `node`, and only for `--env-info` or `--inspect-config`,
	// which our scripts never pass; nothing a stranger supplies reaches it, and
	// it is never part of the app. Fixed in 7.1.0 (28 Nov 2026).
	// Two more advisories of the same kind followed on 4 Dec 2026, with the
	// same reach: backslashes before a double quote (fixed in 7.1.0), and a
	// command that is not a plain program name or path (fixed in 7.1.1).
	// 7.1.2 (29 Nov 2026, 03:57 UTC) fixes all three and is 7 days old on
	// 6 Dec 2026 at 03:57 UTC: take it then and remove these entries (D86).
	"GHSA-ghv9-86vm-4v8m":
		"cross-spawn via ESLint only, our own arguments; take 7.1.2 on 6 Dec 2026 (D86)",
	"GHSA-m6qr-m48x-3xhh":
		"cross-spawn via ESLint only, our own arguments; take 7.1.2 on 6 Dec 2026 (D86)",
	"GHSA-w3gc-668g-rf8f":
		"cross-spawn via ESLint only, our own arguments; take 7.1.2 on 6 Dec 2026 (D86)",
};
const FAIL_LEVELS = new Set(["high", "critical"]);

// One command string through the shell: npm is npm.cmd on Windows, and Node
// warns (DEP0190) when an args array is combined with shell: true.
const r = spawnSync("npm audit --json", { encoding: "utf8", shell: true });
let report;
try {
	report = JSON.parse(r.stdout);
} catch {
	console.error("audit: could not parse npm audit output");
	console.error(r.stdout?.slice(0, 2000) || r.stderr);
	process.exit(2);
}

const vulns = report.vulnerabilities ?? {};
const failing = [];
const allowed = [];
for (const [name, v] of Object.entries(vulns)) {
	if (!FAIL_LEVELS.has(v.severity)) continue;
	// `via` mixes advisory objects (direct) and package names (transitive).
	const advisories = (v.via || []).filter((x) => typeof x === "object");
	const ids = advisories.map((a) => a.url?.split("/").pop()).filter(Boolean);
	const unlisted = ids.filter((id) => !ALLOW[id]);
	if (ids.length === 0) continue; // transitive-only entry; its root advisory is judged on the direct package
	if (unlisted.length === 0)
		allowed.push(
			`${name} (${v.severity}): ${ids.map((id) => `${id} — ${ALLOW[id]}`).join("; ")}`,
		);
	else failing.push(`${name} (${v.severity}): ${unlisted.join(", ")}`);
}

const total = report.metadata?.vulnerabilities ?? {};
console.log(
	`audit: ${total.total ?? 0} advisories (critical ${total.critical ?? 0}, high ${total.high ?? 0}, moderate ${total.moderate ?? 0}, low ${total.low ?? 0})`,
);
if (allowed.length)
	console.log(`audit: allowlisted\n  ${allowed.join("\n  ")}`);
if (failing.length) {
	console.error(
		`audit: FAIL, unlisted high/critical advisories\n  ${failing.join("\n  ")}`,
	);
	process.exit(1);
}
console.log("audit: OK (no unlisted high or critical advisories)");
