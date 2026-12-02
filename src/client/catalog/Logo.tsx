// The tracker's mark: the wordmark over the origin spectrum's five steps,
// Captured to Generative AI. Unknown has no step: it is a gap in knowledge,
// not a place on the scale. The steps read the origin tokens, so a theme that
// recolours the spectrum recolours the logo with it.

const STEPS = ["captured", "digital", "assisted", "hybrid", "synthetic"];

export function SpectrumStrip({
	width = 177,
	height = 4,
}: {
	width?: number;
	height?: number;
}) {
	const gap = 3;
	const step = (width - gap * (STEPS.length - 1)) / STEPS.length;
	return (
		<svg
			width={width}
			height={height}
			viewBox={`0 0 ${width} ${height}`}
			aria-hidden="true"
		>
			{STEPS.map((id, i) => (
				<rect
					key={id}
					x={i * (step + gap)}
					width={step}
					height={height}
					fill={`var(--pt-origin-${id})`}
				/>
			))}
		</svg>
	);
}

export default function Logo() {
	return (
		<span className="flex flex-col gap-1.5">
			<span className="font-display text-[19px] leading-none font-extrabold tracking-[-0.02em] text-white">
				Provenance
				<span className="font-normal text-[#c3c8d1]"> Tracker</span>
			</span>
			<SpectrumStrip />
			<span className="text-[11px] leading-none text-[#aeb4be]">
				by Origen Story
			</span>
		</span>
	);
}
