"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { describeRow, newRow } from "@/lib/score-pad";
import { cn } from "@/lib/utils";
import type { ScoreRow, ScoreSettings } from "@/schemas/score-pad";

type Change<T> = (change: Partial<T>) => void;
const KINDS: Array<[ScoreRow["kind"], string]> = [["points", "Points"], ["bonus", "Bonus"], ["multiplier", "Multiplier"], ["auto", "Automatic bonus"]];

/** Holds what is typed until it reads as a number, so half-typed values never reach the pad. */
export function NumberInput({ id, value, onChange, blank, min, decimal, className, ...rest }: { id?: string; value: number | null; onChange: (value: number | null) => void; blank?: boolean; min?: number; decimal?: boolean; className?: string; placeholder?: string; "aria-label"?: string; disabled?: boolean }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) { setSeen(value); if (Number(text) !== value || (value !== null && !text)) setText(value === null ? "" : String(value)); }
  return <Input id={id} inputMode={decimal ? "decimal" : "numeric"} className={className ?? "h-11 bg-card"} value={text} {...rest}
    onChange={(event) => {
      const next = event.target.value;
      if (!(decimal ? /^-?\d{0,7}(\.\d{0,2})?$/ : /^-?\d{0,7}$/).test(next)) return;
      setText(next);
      if (next === "" && blank) { setSeen(null); onChange(null); }
      else if (/\d/.test(next) && (min === undefined || Number(next) >= min)) { setSeen(Number(next)); onChange(Number(next)); }
    }}
    onBlur={() => setText(value === null ? "" : String(value))} />;
}

export function Segments<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (value: T) => void; disabled?: boolean }) {
  return <div role="group" aria-label={label} className="flex w-fit max-w-full flex-wrap rounded-lg bg-muted p-1">{options.map(([option, text]) => <button key={option} type="button" disabled={disabled} aria-pressed={value === option} onClick={() => onChange(option)} className="min-h-10 rounded-md px-3 text-sm font-medium text-muted-foreground disabled:opacity-60 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">{text}</button>)}</div>;
}

function RowEditor({ row, rows, settings, open, onToggle, onChange, onMove, onRemove }: { open: boolean; onToggle: () => void; row: ScoreRow; rows: ScoreRow[]; settings: ScoreSettings; onChange: Change<ScoreRow>; onMove: (by: 1 | -1) => void; onRemove: () => void }) {
  const index = rows.indexOf(row);
  const id = (name: string) => `${row.id}-${name}`;
  const points = row.points ?? 0;
  const takesAway = points < 0;
  const name = row.label || "this line";
  const multiplied = settings.rounds !== "none" || rows.some((other) => other.kind === "multiplier");
  const sources = rows.filter((other) => (other.kind === "points" || other.kind === "bonus") && (settings.rounds === "none" || row.when === "end" || other.when === "round"));
  const summary = <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"><span className="min-w-0 flex-1"><span className={cn("block truncate font-medium", !row.label && "text-muted-foreground")}>{row.label || "Unnamed line"}</span><span className="block text-sm text-muted-foreground">{describeRow(row, rows)}{settings.rounds !== "none" && row.when === "end" ? ", once at the end" : ""}</span></span><ChevronDown aria-hidden className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} /></button>;
  if (!open) return <li className="rounded-xl bg-card">{summary}</li>;
  return <li className="rounded-xl bg-card">{summary}<div className="space-y-3 px-4 pb-4 pt-1">
    <div className="flex items-end gap-1">
      <Field id={id("label")} label="Name" className="flex-1"><Input id={id("label")} maxLength={40} placeholder={{ points: "Cards, coins, tricks", bonus: "Went out first", multiplier: "Double score", auto: "Upper bonus" }[row.kind]} value={row.label} onChange={(event) => onChange({ label: event.target.value })} className="h-11" /></Field>
      <Button type="button" variant="ghost" size="icon" className="w-9" disabled={!index} aria-label={`Move ${name} up`} onClick={() => onMove(-1)}><ArrowUp aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon" className="w-9" disabled={index === rows.length - 1} aria-label={`Move ${name} down`} onClick={() => onMove(1)}><ArrowDown aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon" className="w-9" disabled={rows.length === 1} aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 aria-hidden /></Button>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field id={id("kind")} label="Type"><select id={id("kind")} className={selectClass} value={row.kind} onChange={(event) => { const { points: worth, reach, unmultiplied } = newRow(event.target.value as ScoreRow["kind"]); onChange({ kind: event.target.value as ScoreRow["kind"], points: worth, reach, unmultiplied, per: 1, onlyOne: false, of: [] }); }}>{KINDS.map(([kind, text]) => <option key={kind} value={kind}>{text}</option>)}</select></Field>
      {settings.rounds !== "none" && <Field id={id("when")} label="Scored"><select id={id("when")} className={selectClass} value={row.when} onChange={(event) => onChange({ when: event.target.value as ScoreRow["when"], of: [] })}><option value="round">Every {settings.roundName.toLocaleLowerCase() || "round"}</option><option value="end">Once, at the end</option></select></Field>}
      {row.kind === "multiplier" ? <>
        <Field id={id("how")} label="How"><select id={id("how")} className={selectClass} value={row.points === null ? "typed" : "tick"} onChange={(event) => onChange({ points: event.target.value === "typed" ? null : 2 })}><option value="tick">Tick a box</option><option value="typed">Type a number</option></select></Field>
        {row.points !== null && <Field id={id("points")} label="Multiply by"><NumberInput id={id("points")} decimal value={row.points} onChange={(value) => onChange({ points: value ?? 1 })} /></Field>}
      </> : <>
        <Field id={id("sign")} label="Effect"><select id={id("sign")} className={selectClass} value={takesAway ? "minus" : "plus"} onChange={(event) => onChange({ points: (event.target.value === "minus" ? -1 : 1) * (Math.abs(points) || 1) })}><option value="plus">Adds</option><option value="minus">Takes away</option></select></Field>
        <Field id={id("points")} label={row.kind === "points" ? "Points each" : "Points"}><NumberInput id={id("points")} decimal min={0} value={Math.abs(points)} onChange={(value) => onChange({ points: (takesAway ? -1 : 1) * (value ?? 0) })} /></Field>
        {row.kind === "points" && <Field id={id("per")} label="For every"><NumberInput id={id("per")} min={1} value={row.per} onChange={(value) => onChange({ per: value ?? 1 })} /></Field>}
        {row.kind === "auto" && <Field id={id("reach")} label="On reaching"><NumberInput id={id("reach")} value={row.reach} onChange={(value) => onChange({ reach: value ?? 0 })} /></Field>}
      </>}
    </div>
    {row.kind === "auto" && sources.length > 0 && <fieldset><legend className="text-sm font-medium">Counting</legend><p className="text-sm text-muted-foreground">Leave them all off to count everything.</p><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">{sources.map((source) => <label key={source.id} className="flex min-h-9 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={row.of.includes(source.id)} onChange={() => onChange({ of: row.of.includes(source.id) ? row.of.filter((other) => other !== source.id) : [...row.of, source.id] })} />{source.label || "Unnamed line"}</label>)}</div></fieldset>}
    {(row.kind === "bonus" || (row.kind !== "multiplier" && multiplied)) && <div className="flex flex-wrap gap-x-6 gap-y-1">
      {row.kind === "bonus" && settings.scoring !== "shared" && <div className="flex min-h-10 items-center gap-2"><Switch id={id("one")} checked={row.onlyOne} onCheckedChange={(onlyOne) => onChange({ onlyOne })} /><Label htmlFor={id("one")}>Only one can have it</Label></div>}
      {multiplied && <div className="flex min-h-10 items-center gap-2"><Switch id={id("flat")} checked={row.unmultiplied} onCheckedChange={(unmultiplied) => onChange({ unmultiplied })} /><Label htmlFor={id("flat")}>Never multiplied</Label></div>}
    </div>}
  </div></li>;
}

/** Every rule a pad can have. Used for templates, for one game, and for a game already under way. */
export function SettingsEditor({ settings, onChange, underway }: { settings: ScoreSettings; onChange: (settings: ScoreSettings) => void; /** Scores exist, so the columns can't change. */ underway?: boolean }) {
  const [open, setOpen] = useState("");
  const set: Change<ScoreSettings> = (change) => onChange({ ...settings, ...change });
  const setRows = (rows: ScoreRow[]) => { const ids = new Set(rows.map((row) => row.id)); set({ rows: rows.map((row) => ({ ...row, of: row.of.filter((id) => ids.has(id)) })) }); };
  const round = settings.roundName.toLocaleLowerCase() || "round";
  return <div className="space-y-8">
    <section aria-label="The game" className="space-y-5">
      {!underway && <div className="space-y-1.5"><p className="text-sm font-medium">Who gets a score?</p><Segments label="Who gets a score?" value={settings.scoring} onChange={(scoring) => set({ scoring })} options={[["players", "Each player"], ["teams", "Teams"], ["shared", "Everyone together"]]} /></div>}
      {settings.scoring !== "shared" && <div className="space-y-1.5"><p className="text-sm font-medium">Who wins?</p><Segments label="Who wins?" value={settings.lowestWins ? "low" : "high"} onChange={(value) => set({ lowestWins: value === "low" })} options={[["high", "Highest score"], ["low", "Lowest score"]]} /></div>}
      {!(underway && settings.rounds === "none") && <div className="space-y-1.5"><p className="text-sm font-medium">How many rounds?</p><Segments label="How many rounds?" value={settings.rounds} onChange={(rounds) => set({ rounds })} options={underway ? [["open", "As many as it takes"], ["fixed", "A set number"]] : [["none", "No rounds"], ["open", "As many as it takes"], ["fixed", "A set number"]]} /></div>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {settings.rounds === "fixed" && <Field id="round-count" label="Rounds"><NumberInput id="round-count" min={1} value={settings.roundCount} onChange={(value) => set({ roundCount: Math.min(99, value ?? 1) })} /></Field>}
        {settings.rounds !== "none" && <Field id="round-name" label="Each one is a"><Input id="round-name" maxLength={20} placeholder="Round" value={settings.roundName} onChange={(event) => set({ roundName: event.target.value })} className="h-11 bg-card" /></Field>}
        <Field id="start-score" label="Start with"><NumberInput id="start-score" value={settings.start} onChange={(value) => set({ start: value ?? 0 })} /></Field>
        <Field id="target-score" label="Game ends at"><NumberInput id="target-score" blank placeholder="No limit" value={settings.target} onChange={(target) => set({ target })} /></Field>
      </div>
      {settings.rounds === "fixed" && settings.roundCount <= 20 && <fieldset><legend className="text-sm font-medium">What each {round} counts for</legend><div className="mt-2 flex flex-wrap gap-2">{Array.from({ length: settings.roundCount }, (_, index) => <label key={index} className="flex items-center gap-1.5 text-sm text-muted-foreground">{index + 1}<span className="flex items-center rounded-md border border-input bg-card pl-2 text-foreground">×<NumberInput decimal aria-label={`${settings.roundName} ${index + 1} multiplier`} className="h-10 w-12 border-0 bg-transparent px-1" value={settings.roundMultipliers[index] ?? 1} onChange={(value) => set({ roundMultipliers: Array.from({ length: settings.roundCount }, (_, other) => other === index ? value ?? 1 : settings.roundMultipliers[other] ?? 1) })} /></span></label>)}</div></fieldset>}
    </section>
    <section aria-label="What scores">
      <h3 className="text-lg font-bold">What scores</h3>
      <ul className="mt-3 space-y-2">{settings.rows.map((row, index) => <RowEditor key={row.id} open={open === row.id} onToggle={() => setOpen(open === row.id ? "" : row.id)} row={row} rows={settings.rows} settings={settings} onChange={(change) => setRows(settings.rows.map((other) => other.id === row.id ? { ...other, ...change } : other))}
        onMove={(by) => { const rows = [...settings.rows]; rows.splice(index, 1); rows.splice(index + by, 0, row); setRows(rows); }} onRemove={() => setRows(settings.rows.filter((other) => other.id !== row.id))} />)}</ul>
      <div className="mt-3 flex flex-wrap gap-2">{KINDS.map(([kind, text]) => <Button key={kind} type="button" variant="outline" disabled={settings.rows.length >= 40} onClick={() => { const row = newRow(kind); setRows([...settings.rows, row]); setOpen(row.id); }}><Plus aria-hidden />{text}</Button>)}</div>
    </section>
  </div>;
}
