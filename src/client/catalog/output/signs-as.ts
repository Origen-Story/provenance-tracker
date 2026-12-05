// Pure: the "Signs as" line, from this machine's signing and identity status.
// Signing stops when an identity is set up but cannot be used, so the line
// is ready only when both are.

interface PairStatus {
	configured: boolean;
	problem: string | null;
}

export function signsAsLine(
	signing: PairStatus,
	identity: PairStatus | null,
): { ready: boolean; status: string; text: string } {
	if (!signing.configured)
		return {
			ready: false,
			status: "not set up",
			text:
				signing.problem ??
				"No certificate signs this project on this machine yet.",
		};
	if (signing.problem)
		return { ready: false, status: "needs attention", text: signing.problem };
	if (identity?.configured && identity.problem)
		return {
			ready: false,
			status: "needs attention",
			text: `Your identity: ${identity.problem}. Signing stops until it is fixed or cleared in Settings.`,
		};
	return {
		ready: true,
		status: "ready",
		text: identity?.configured
			? "The certificate and your identity are set in this project's Settings, on this machine."
			: "The certificate is set in this project's Settings, on this machine; no identity is added.",
	};
}
