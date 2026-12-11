// Small pieces the pages share, in the app's look (app.css tokens). The rules
// they keep: one filled button per area (the main action); a disabled button
// stays readable and, given a reason, says why when pressed; a clickable card
// has a border, a chevron and a hover state, an information panel is flat grey.

import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Tone } from "./labels.ts";

export function PageTitle({
	title,
	description,
	actions,
}: {
	title: string;
	description?: ReactNode;
	/** The page's main action, at the right of the title. */
	actions?: ReactNode;
}) {
	return (
		<div className="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div className="min-w-0">
				<h1 className="text-[2.25rem] leading-tight text-text-primary">
					{title}
				</h1>
				{description && (
					<p className="text-[15px] text-text-secondary mt-1.5">
						{description}
					</p>
				)}
			</div>
			{actions && <div className="flex gap-3">{actions}</div>}
		</div>
	);
}

/** A white panel with a border: a form or a list you work in. */
export function Card({
	children,
	className = "",
	bare,
}: {
	children: ReactNode;
	className?: string;
	/** No panel of its own: for a form inside a section that already is one. */
	bare?: boolean;
}) {
	return (
		<div
			className={`${bare ? "" : "bg-card-bg border border-border"} rounded-xl p-5 ${className}`}
		>
			{children}
		</div>
	);
}

/** Flat grey, no border: information only, nothing in it to click. */
export function InfoPanel({
	children,
	className = "",
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={`bg-info-bg rounded-xl p-5 ${className}`}>{children}</div>
	);
}

export function Chevron({ className = "" }: { className?: string }) {
	return (
		<svg
			width="20"
			height="20"
			viewBox="0 0 22 22"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			aria-hidden="true"
			className={`text-accent shrink-0 ${className}`}
		>
			<path d="M8 5l6 6-6 6" />
		</svg>
	);
}

/** A card that goes somewhere: bordered, a chevron, blue edge on hover. */
export function CardLink({
	to,
	children,
	className = "",
	tone,
}: {
	to: string;
	children: ReactNode;
	className?: string;
	/** "attention": an amber edge, for a card that asks for work. */
	tone?: "attention";
}) {
	const edge =
		tone === "attention"
			? "border-unsaved bg-unsaved/5"
			: "border-border-strong/60 bg-card-bg";
	return (
		<Link
			to={to}
			className={`block no-underline text-text-primary hover:text-text-primary border rounded-xl transition-[border-color,transform] duration-150 hover:border-accent hover:-translate-y-px ${edge} ${className}`}
		>
			{children}
		</Link>
	);
}

/** The API's own words when something went wrong. */
export function Problem({ error }: { error: unknown }) {
	if (!error) return null;
	return (
		<p
			role="alert"
			className="text-sm text-danger bg-danger/10 border border-danger/30 rounded-lg px-3 py-2"
		>
			{error instanceof Error ? error.message : String(error)}
		</p>
	);
}

export function Loading() {
	return <p className="text-text-secondary text-sm">Loading…</p>;
}

const TONE_CLASS: Record<Tone, string> = {
	good: "bg-success/12 text-success",
	// Its own look, apart from a problem: a ring rather than a fill (D106).
	caution: "text-warning ring-1 ring-inset ring-warning",
	bad: "bg-warning/12 text-warning",
};

/**
 * A small label: ok in green, anything else in the warning colour; or a
 * tone, where "caution" (sound, but something to note) has a look of its own.
 */
export function Status({
	ok,
	tone,
	children,
}: {
	ok?: boolean;
	tone?: Tone;
	children: ReactNode;
}) {
	const t: Tone = tone ?? (ok ? "good" : "bad");
	return (
		<span
			className={`text-xs font-semibold px-2 py-0.5 rounded-full ${TONE_CLASS[t]}`}
		>
			{children}
		</span>
	);
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "quiet";

const BUTTON_BASE =
	"inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap no-underline transition-colors";
const BUTTON_SIZE = {
	lg: "h-13 px-6 text-base",
	md: "h-10 px-4 text-sm",
	sm: "h-8 px-3 text-[13px]",
};
const BUTTON_VARIANT: Record<ButtonVariant, string> = {
	primary:
		"bg-accent text-white border border-accent hover:bg-accent-hover hover:border-accent-hover hover:text-white",
	secondary:
		"bg-card-bg text-text-primary border border-border-strong hover:border-text-primary hover:text-text-primary",
	danger:
		"bg-card-bg text-danger border border-danger hover:bg-danger hover:text-white",
	quiet: "text-accent border border-transparent hover:text-accent-hover",
};
// Not ready yet: still readable, with a dashed edge so it reads as waiting.
const BUTTON_WAITING =
	"bg-info-bg text-text-secondary border border-dashed border-border-strong cursor-not-allowed";

export function buttonClass(
	variant: ButtonVariant = "secondary",
	size: "lg" | "md" | "sm" = "md",
) {
	return `${BUTTON_BASE} ${BUTTON_SIZE[size]} ${BUTTON_VARIANT[variant]}`;
}

export function Button({
	children,
	onClick,
	type = "button",
	disabled,
	quiet,
	variant,
	size = "md",
	why,
	label,
}: {
	children: ReactNode;
	onClick?: () => void;
	type?: "button" | "submit";
	disabled?: boolean;
	/** Older name for variant="quiet". */
	quiet?: boolean;
	/** Default: primary for a form's submit button, else secondary. */
	variant?: ButtonVariant;
	size?: "lg" | "md" | "sm";
	/** While disabled: what is missing, said when the button is pressed. */
	why?: string;
	/** An accessible name, for a button whose text alone is unclear. */
	label?: string;
}) {
	const [asked, setAsked] = useState(false);
	const v: ButtonVariant =
		variant ?? (quiet ? "quiet" : type === "submit" ? "primary" : "secondary");
	const look = disabled
		? `${BUTTON_BASE} ${BUTTON_SIZE[size]} ${v === "quiet" ? "text-text-secondary border border-transparent cursor-not-allowed" : BUTTON_WAITING}`
		: buttonClass(v, size);
	if (disabled && why) {
		// Focusable and pressable, so pressing it can say what is missing.
		return (
			<span className="inline-flex flex-wrap items-center gap-3">
				<button
					type="button"
					aria-disabled="true"
					aria-label={label}
					onClick={() => setAsked(true)}
					className={look}
				>
					{children}
				</button>
				{asked && (
					<span role="status" className="text-sm text-warning">
						{why}
					</span>
				)}
			</span>
		);
	}
	return (
		<button
			type={type}
			onClick={onClick}
			disabled={disabled}
			aria-label={label}
			className={look}
		>
			{children}
		</button>
	);
}

const FIELD =
	"w-full bg-card-bg border border-border-strong rounded-lg px-3 text-sm text-text-primary";

export function TextField({
	label,
	value,
	onChange,
	placeholder,
	hint,
	mono,
}: {
	label: string;
	value: string;
	onChange: (v: string) => void;
	placeholder?: string;
	hint?: string;
	/** Paths, addresses and other text read character by character. */
	mono?: boolean;
}) {
	return (
		<label className="block">
			<span className="block text-sm font-semibold text-text-primary mb-1.5">
				{label}
			</span>
			<input
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder}
				className={`${FIELD} h-10 ${mono ? "font-mono text-[13px]" : ""}`}
			/>
			{hint && (
				<span className="block text-[13px] text-text-secondary mt-1.5">
					{hint}
				</span>
			)}
		</label>
	);
}

/** An ISO time as the reader's local date and time, briefly. */
export function when(iso: string | null): string {
	if (!iso) return "never";
	return new Date(iso).toLocaleString(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
}

export function TextArea({
	label,
	value,
	onChange,
	rows = 3,
	hint,
}: {
	label: string;
	value: string;
	onChange: (v: string) => void;
	rows?: number;
	hint?: string;
}) {
	return (
		<label className="block">
			<span className="block text-sm font-semibold text-text-primary mb-1.5">
				{label}
			</span>
			<textarea
				value={value}
				rows={rows}
				onChange={(e) => onChange(e.target.value)}
				className={`${FIELD} py-2 leading-relaxed`}
			/>
			{hint && (
				<span className="block text-[13px] text-text-secondary mt-1.5">
					{hint}
				</span>
			)}
		</label>
	);
}

export function Select({
	label,
	value,
	onChange,
	options,
}: {
	label: string;
	value: string;
	onChange: (v: string) => void;
	options: Array<{ value: string; label: string; group?: string }>;
}) {
	const groups = [...new Set(options.map((o) => o.group ?? ""))];
	const item = (o: { value: string; label: string }) => (
		<option key={o.value} value={o.value}>
			{o.label}
		</option>
	);
	return (
		<label className="block">
			<span className="block text-sm font-semibold text-text-primary mb-1.5">
				{label}
			</span>
			<select
				value={value}
				onChange={(e) => onChange(e.target.value)}
				className={`${FIELD} h-10`}
			>
				{groups.length === 1
					? options.map(item)
					: groups.map((g) => (
							<optgroup key={g} label={g}>
								{options.filter((o) => (o.group ?? "") === g).map(item)}
							</optgroup>
						))}
			</select>
		</label>
	);
}

export function Checkbox({
	label,
	checked,
	onChange,
	hint,
}: {
	label: string;
	checked: boolean;
	onChange: (v: boolean) => void;
	hint?: string;
}) {
	return (
		<label className="flex items-start gap-2.5 text-sm text-text-primary cursor-pointer">
			<input
				type="checkbox"
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
				className="mt-0.5 size-4 accent-accent"
			/>
			<span>
				<span className="font-semibold">{label}</span>
				{hint && (
					<span className="block text-[13px] text-text-secondary mt-0.5">
						{hint}
					</span>
				)}
			</span>
		</label>
	);
}

/** A titled part of a page. */
export function Section({
	title,
	children,
	aside,
	id,
}: {
	title: string;
	children: ReactNode;
	aside?: ReactNode;
	/** For a link to this section (page#id). */
	id?: string;
}) {
	return (
		<section id={id} className={id ? "scroll-mt-6" : undefined}>
			<div className="flex items-center justify-between mb-3">
				<h2 className="text-lg text-text-primary">{title}</h2>
				{aside}
			</div>
			{children}
		</section>
	);
}

/**
 * A form's save controls, kept in view at the top of the window while the
 * form is scrolled through: what is unsaved, an optional reason, Save, Discard.
 * Unsaved changes turn it amber. It sits first in a Card and spans its width.
 * A page with a sticky header of its own sets --sticky-offset to its height.
 */
export function SaveBar({
	count,
	saving,
	onSave,
	onUndo,
	error,
	note,
	onNote,
	saveLabel = "Save",
	blocked,
	changedUnderneath,
}: {
	count: number;
	saving: boolean;
	onSave: () => void;
	onUndo: () => void;
	error?: unknown;
	note?: string;
	onNote?: (v: string) => void;
	saveLabel?: string;
	/** Something in the form must be put right before it can be saved. */
	blocked?: boolean;
	/** Said when the saved record changed under unsaved edits (draft.ts). */
	changedUnderneath?: string;
}) {
	return (
		<div
			className={`sticky top-[var(--sticky-offset,0px)] z-10 -mx-5 -mt-5 mb-5 px-5 py-2.5 border-b rounded-t-xl space-y-2 ${count ? "bg-[color-mix(in_srgb,var(--os-unsaved)_10%,var(--os-card))] border-unsaved/40" : "bg-card-bg border-border"}`}
		>
			<div className="flex flex-wrap items-center gap-2">
				{count > 0 && (
					<span
						className="size-2.5 rounded-full bg-unsaved"
						aria-hidden="true"
					/>
				)}
				<span
					className={`text-sm ${count ? "font-semibold text-warning" : "text-text-secondary"}`}
				>
					{count
						? `${count} unsaved change${count > 1 ? "s" : ""}`
						: "All changes saved"}
				</span>
				{onNote && count > 0 && (
					<input
						value={note ?? ""}
						onChange={(e) => onNote(e.target.value)}
						placeholder="Why (optional, kept in the history)"
						className="flex-1 min-w-48 bg-card-bg border border-border-strong rounded-lg px-2.5 h-8 text-[13px] text-text-primary"
					/>
				)}
				<span className="ml-auto flex gap-2">
					{count > 0 && (
						<Button size="sm" onClick={onUndo} disabled={saving}>
							Discard
						</Button>
					)}
					<Button
						size="sm"
						variant="primary"
						onClick={onSave}
						disabled={!count || saving || blocked}
					>
						{saving ? "Saving…" : saveLabel}
					</Button>
				</span>
			</div>
			<ChangedUnderneath words={changedUnderneath} />
			<Problem error={error} />
		</div>
	);
}

/** That the saved record changed under a form's unsaved edits, in words (draft.ts), or nothing. */
export function ChangedUnderneath({ words }: { words?: string }) {
	if (!words) return null;
	return (
		<p role="status" className="text-[13px] text-warning">
			{words}
		</p>
	);
}

/** The arrow on a folded section: right when closed, down when open. */
export function FoldMark() {
	return (
		<svg
			width="14"
			height="14"
			viewBox="0 0 14 14"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			aria-hidden="true"
			className="transition-transform group-open:rotate-90 shrink-0"
		>
			<path d="M5 3l4 4-4 4" />
		</svg>
	);
}

/** A section that folds: its title, a hint beside it, and what is in it. */
export function Fold({
	id,
	title,
	hint,
	aside,
	open,
	children,
}: {
	id: string;
	title: string;
	hint: string;
	aside?: string;
	open?: boolean;
	children: ReactNode;
}) {
	return (
		<details
			id={id}
			open={open}
			className="group bg-card-bg border border-border rounded-xl scroll-mt-24"
		>
			<summary className="list-none cursor-pointer flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 rounded-xl hover:bg-card-hover">
				<span className="text-accent">
					<FoldMark />
				</span>
				<span className="font-display text-lg font-bold tracking-[-0.02em] text-text-primary">
					{title}
				</span>
				<span className="text-[13px] text-text-secondary">{hint}</span>
				{aside && (
					<span className="ml-auto text-[13px] text-text-secondary">
						{aside}
					</span>
				)}
			</summary>
			<div className="border-t border-border">{children}</div>
		</details>
	);
}
