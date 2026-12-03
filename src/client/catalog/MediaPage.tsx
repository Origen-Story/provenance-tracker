// Getting files into the project: Scan folders (find, read, suggest) on top,
// or adding the first media folder there when there is none; then the media
// folders, copying or downloading new files in, and what ran lately.

import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { projects } from "./api.ts";
import { CopyIn } from "./media/AddFiles.tsx";
import { RecentRuns, ScanPanel } from "./media/Jobs.tsx";
import { OnTheWeb } from "./media/OnTheWeb.tsx";
import { MediaFolders } from "./media/Roots.tsx";
import { Loading, PageTitle, Problem } from "./ui.tsx";

export default function MediaPage() {
	const { projectId } = useParams();
	const { data, isLoading, error } = useQuery({
		queryKey: ["catalog", projectId, "summary"],
		queryFn: () => projects.summary(projectId!),
	});
	if (isLoading) return <Loading />;
	if (error || !data)
		return <Problem error={error ?? "This project could not be read"} />;
	return (
		<div className="space-y-7">
			<PageTitle
				title="Media"
				description="Where this project's files live, and bringing new ones in."
			/>
			<ScanPanel projectId={projectId!} summary={data} />
			<OnTheWeb projectId={projectId!} />
			<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
				<MediaFolders
					projectId={projectId!}
					roots={data.roots}
					byRoot={data.counts.byRoot}
				/>
				<aside className="space-y-4 min-w-0">
					<CopyIn projectId={projectId!} roots={data.roots} />
					<RecentRuns projectId={projectId!} runs={data.runs} />
				</aside>
			</div>
		</div>
	);
}
