// A project's sources by origin, as one bar: each spectrum position a
// segment as wide as its share, in legend order; unknown drawn as a hatch.
// Read aloud as the counts, so the bar is never the only way to know them.

import { POSITIONS, dotStyle } from "./originClasses.js";

type Position = { id: string; label: string };

export function originMixWords(byOrigin: Record<string, number>): string {
	const parts = (POSITIONS as Position[])
		.filter((p) => (byOrigin[p.id] ?? 0) > 0)
		.map((p) => `${byOrigin[p.id]} ${p.label}`);
	return parts.length ? parts.join(", ") : "No sources yet";
}

export default function OriginMix({
	byOrigin,
	className = "",
}: {
	byOrigin: Record<string, number>;
	className?: string;
}) {
	const present = (POSITIONS as Position[]).filter(
		(p) => (byOrigin[p.id] ?? 0) > 0,
	);
	return (
		<span
			role="img"
			aria-label={originMixWords(byOrigin)}
			title={originMixWords(byOrigin)}
			className={`flex h-2 rounded-full overflow-hidden gap-px bg-border ${className}`}
		>
			{present.map((p) => (
				<span
					key={p.id}
					style={{ ...dotStyle(p.id), flexGrow: byOrigin[p.id] }}
					className="basis-0 min-w-1"
				/>
			))}
		</span>
	);
}
