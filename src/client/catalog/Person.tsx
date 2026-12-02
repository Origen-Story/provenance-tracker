// The name edits from this machine are recorded under (this machine's
// settings, never a project's). Edits are refused until it is set. It is
// changed from the header: the person's name there opens this form in a
// popover (PERSON_POPOVER), and any page can open it the same way.

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { machine } from "./api.ts";
import { Button, Card, Problem, TextField } from "./ui.tsx";

export const machineKey = ["catalog", "machine"];

/** The id of the header's popover holding PersonForm: a button opens it with popoverTarget. */
export const PERSON_POPOVER = "your-name";

export function useMachine() {
	return useQuery({ queryKey: machineKey, queryFn: machine.get });
}

export default function PersonForm() {
	const qc = useQueryClient();
	const current = useMachine();
	const [name, setName] = useState<string | null>(null);
	const saved = current.data?.person ?? "";
	const value = name ?? saved;
	const save = useMutation({
		mutationFn: () => machine.setPerson(value.trim()),
		onSuccess: (r) => {
			qc.setQueryData(machineKey, r);
			setName(null);
		},
	});
	const changed = value.trim() !== saved;
	const submit = (e: FormEvent) => {
		e.preventDefault();
		if (changed && value.trim()) save.mutate();
	};
	return (
		<Card>
			<form onSubmit={submit} className="space-y-3">
				{current.data && !saved && (
					<p className="text-sm text-warning">
						Set your name before editing: every change is recorded under it.
					</p>
				)}
				<TextField
					label="Your name on this machine"
					value={value}
					onChange={(v) => {
						setName(v);
						save.reset();
					}}
					placeholder="A. Person"
					hint="Recorded with each change you make, in every project, from this machine. Kept in this machine's settings, not in a project."
				/>
				<div className="flex items-center gap-3">
					<Button
						type="submit"
						disabled={!changed || !value.trim() || save.isPending}
					>
						{save.isPending ? "Saving…" : "Save my name"}
					</Button>
					{save.isSuccess && !changed && (
						<span className="text-xs text-success">Saved.</span>
					)}
				</div>
				<Problem error={current.error ?? save.error} />
			</form>
		</Card>
	);
}
