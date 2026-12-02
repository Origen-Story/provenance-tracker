// Which parts of the asset page hold unsaved changes. Each form saves on its
// own; this only lets the page's header say where something is unsaved, and
// the browser warn before the page is closed with it.

import {
	createContext,
	useContext,
	useEffect,
	useState,
	type ReactNode,
} from "react";

type Report = (id: string, count: number) => void;

const Reports = createContext<Report>(() => {});

export interface Unsaved {
	/** The section's element id, to scroll to. */
	id: string;
	label: string;
	count: number;
}

const LABELS: Record<string, string> = {
	"how-it-was-made": "How it was made",
	details: "Details",
	generation: "Generation details",
};

export function DirtyProvider({
	children,
}: {
	children: (unsaved: Unsaved[]) => ReactNode;
}) {
	const [counts, setCounts] = useState<Record<string, number>>({});
	const report: Report = (id, count) =>
		setCounts((c) => (c[id] === count ? c : { ...c, [id]: count }));
	const unsaved = Object.entries(counts)
		.filter(([, n]) => n > 0)
		.map(([id, count]) => ({ id, label: LABELS[id] ?? id, count }));
	const any = unsaved.length > 0;
	useEffect(() => {
		if (!any) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [any]);
	return (
		<Reports.Provider value={report}>{children(unsaved)}</Reports.Provider>
	);
}

/** A form tells the page how many of its changes are unsaved. */
export function useReportUnsaved(id: string, count: number) {
	const report = useContext(Reports);
	useEffect(() => {
		report(id, count);
		return () => report(id, 0);
	}, [id, count]);
}
