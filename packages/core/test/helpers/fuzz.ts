// How long a fuzz test looks, and from where. Every run tries the same inputs
// (a fixed seed), so a pull request never fails for something it didn't do.
// To look further, ask for more runs and a new seed each time:
//
//   FUZZ_RUNS=20000 npx vitest run fuzz --testTimeout=300000
//
// A failure prints its seed and the smallest input that still fails. Fix the
// reader, and keep that input as an ordinary test beside the reader's others.

import type { Parameters } from "fast-check";

export function fuzz<T>(runs = 300): Parameters<T> {
	const asked = Number(process.env.FUZZ_RUNS);
	return asked > 0 ? { numRuns: asked } : { numRuns: runs, seed: 20261222 };
}
