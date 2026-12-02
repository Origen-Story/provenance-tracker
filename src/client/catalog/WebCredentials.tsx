// What this machine does about Content Credentials a file keeps on the web
// (D74): never fetch them, fetch them from hosts on a list, or from any host.
// This machine's setting, not a project's, so it sits on the Projects page.
// The Media page asks the same question the first time a project meets such
// a file (media/OnTheWeb.tsx).

import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { machine, type WebCredentialMode, type WebCredentials } from "./api.ts";
import { machineKey, useMachine } from "./Person.tsx";
import { Button, Card, Problem } from "./ui.tsx";
import {
	MODES,
	WHAT_A_FETCH_REVEALS,
	hostsInForce,
	modeSentence,
} from "./web-credentials.ts";

/** Keep every page's picture of this machine, and of what projects wait on, current. */
export function useWebCredentialChanges() {
	const qc = useQueryClient();
	const changed = (r: { credentialsOnTheWeb: WebCredentials }) => {
		qc.setQueryData(machineKey, (old: { person: string | null } | undefined) =>
			old ? { ...old, credentialsOnTheWeb: r.credentialsOnTheWeb } : old,
		);
		return qc.invalidateQueries({
			predicate: (q) => q.queryKey.at(-1) === "credentials-on-the-web",
		});
	};
	const setMode = useMutation({
		mutationFn: (mode: WebCredentialMode) => machine.setWebCredentialMode(mode),
		onSuccess: changed,
	});
	const decide = useMutation({
		mutationFn: (v: { host: string; decision: "allow" | "leave" | "forget" }) =>
			machine.decideHost(v.host, v.decision),
		onSuccess: changed,
	});
	return { setMode, decide };
}

/** The three modes, as choices that say what each does. Choosing one sets it. */
export function ModeChoice({
	current,
	onChoose,
	busy,
}: {
	current: WebCredentialMode | null;
	onChoose: (mode: WebCredentialMode) => void;
	busy: boolean;
}) {
	const name = useId();
	return (
		<fieldset className="space-y-2" disabled={busy}>
			<legend className="sr-only">Fetching credentials from the web</legend>
			{MODES.map((m) => {
				const on = current === m.mode;
				return (
					<label
						key={m.mode}
						className={`flex items-start gap-3 rounded-[10px] cursor-pointer ${on ? "border-2 border-accent bg-accent/5 px-[15px] py-[13px]" : "border border-border-strong/60 bg-card-bg px-4 py-3.5 hover:border-accent"}`}
					>
						<input
							type="radio"
							name={name}
							checked={on}
							onChange={() => onChoose(m.mode)}
							className="mt-0.5 size-4 shrink-0 accent-accent"
						/>
						<span>
							<span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text-primary">
								{m.label}
								{m.recommended && (
									<span className="text-[11px] font-semibold uppercase tracking-wide text-success bg-success/10 rounded-full px-2 py-0.5">
										Recommended
									</span>
								)}
							</span>
							<span className="block text-[13px] text-text-secondary mt-1">
								{m.hint}
							</span>
						</span>
					</label>
				);
			})}
		</fieldset>
	);
}

export default function WebCredentialsForm() {
	const current = useMachine();
	const { setMode, decide } = useWebCredentialChanges();
	const [host, setHost] = useState("");
	const c = current.data?.credentialsOnTheWeb;
	if (!c) return <Problem error={current.error} />;
	const add = (e: FormEvent) => {
		e.preventDefault();
		if (!host.trim()) return;
		decide.mutate(
			{ host: host.trim(), decision: "allow" },
			{ onSuccess: () => setHost("") },
		);
	};
	const busy = setMode.isPending || decide.isPending;
	const yours = c.hosts.filter((h) => !c.left.includes(h));
	const listed = c.mode === "listed";
	return (
		<Card className="space-y-4">
			<div>
				<h2 className="text-lg text-text-primary">
					Content Credentials kept on the web
				</h2>
				<p className="text-sm text-text-secondary mt-1.5">
					Some files carry only a web address for their Content Credentials
					(Adobe Firefly video does this). Should the tracker fetch them? This
					machine {modeSentence(c.mode)}.
				</p>
			</div>
			<ModeChoice
				current={c.mode}
				onChoose={(m) => setMode.mutate(m)}
				busy={busy}
			/>
			<p className="text-[13px] text-text-secondary">{WHAT_A_FETCH_REVEALS}</p>
			{(listed || c.left.length > 0) && (
				<div className="space-y-3 border-t border-border pt-4">
					{listed && (
						<form onSubmit={add}>
							<label
								htmlFor="add-host"
								className="block text-sm font-semibold text-text-primary mb-1.5"
							>
								Add a host
							</label>
							<div className="flex gap-2">
								<input
									id="add-host"
									value={host}
									onChange={(e) => {
										setHost(e.target.value);
										decide.reset();
									}}
									placeholder="credentials.example.org"
									className="flex-1 min-w-0 h-10 bg-card-bg border border-border-strong rounded-lg px-3 font-mono text-[13px] text-text-primary"
								/>
								<Button
									type="submit"
									variant="secondary"
									disabled={busy || !host.trim()}
								>
									Add
								</Button>
							</div>
							<span className="block text-[13px] text-text-secondary mt-1.5">
								A host name, or an https address to take the host from.
							</span>
						</form>
					)}
					<ul className="divide-y divide-border">
						{listed &&
							hostsInForce(c).map((h) => (
								<li key={h} className="flex items-center gap-3 py-2">
									<span className="font-mono text-[13px] text-text-primary min-w-0 break-all">
										{h}
									</span>
									{c.builtIn.includes(h) && (
										<span className="text-xs text-text-secondary">
											built in
										</span>
									)}
									<span className="ml-auto">
										<Button
											size="sm"
											disabled={busy}
											label={`${yours.includes(h) ? "Remove" : "Leave"} ${h}`}
											onClick={() =>
												decide.mutate({
													host: h,
													decision: yours.includes(h) ? "forget" : "leave",
												})
											}
										>
											{yours.includes(h) ? "Remove" : "Leave"}
										</Button>
									</span>
								</li>
							))}
						{c.left.map((h) => (
							<li key={h} className="flex items-center gap-3 py-2">
								<span className="font-mono text-[13px] text-text-secondary min-w-0 break-all">
									{h}
								</span>
								<span className="text-xs text-text-secondary">
									left: not fetched from
								</span>
								<span className="ml-auto">
									<Button
										size="sm"
										disabled={busy}
										onClick={() =>
											decide.mutate({ host: h, decision: "forget" })
										}
									>
										{c.builtIn.includes(h) ? "Fetch from it again" : "Forget"}
									</Button>
								</span>
							</li>
						))}
					</ul>
				</div>
			)}
			<Problem error={setMode.error ?? decide.error} />
		</Card>
	);
}
