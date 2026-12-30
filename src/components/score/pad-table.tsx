"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Crown, Trash2 } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { Keypad, pressKey } from "@/components/score/keypad";
import { Button } from "@/components/ui/button";
import { describeRow, hasEntries, leadingSeats, padRows, readEntry, rowPoints, scoreSeat, setCell, signed } from "@/lib/score-pad";
import { cn } from "@/lib/utils";
import type { LiveScore, ScoreCells, ScoreRow, Seat } from "@/schemas/score-pad";

interface Spot { sheet: string; row: string; seat: string }
interface PadTableProps { game: LiveScore; onChange: (change: (game: LiveScore) => LiveScore) => void; disabled?: boolean; label: string }

const FACTORS = [0.5, 1, 1.5, 2, 3, 4, 5, 10];
const typed = (row: ScoreRow) => row.kind === "points" || (row.kind === "multiplier" && row.points === null);
const minus = (value: number) => String(value).replace("-", "−");
const box = "flex h-12 w-full min-w-14 flex-col items-center justify-center rounded-md border border-input bg-background font-headline text-lg font-bold leading-none tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-60";
const side = "sticky left-0 z-10 w-[6.75rem] min-w-[6.75rem] max-w-[6.75rem] bg-card pl-3 pr-1 text-left align-middle sm:w-44 sm:min-w-44 sm:max-w-44";

/** The score pad: a column for each player or team, a line for each thing that scores. */
export function PadTable({ game, onChange, disabled, label }: PadTableProps) {
  const { settings, seats, rounds } = game;
  const rows = padRows(settings);
  const played = settings.rounds === "none" ? [] : rounds;
  // One typed line per round is entered straight into the round, like a paper pad.
  const only = rows.round.length === 1 && typed(rows.round[0]!) ? rows.round[0]! : null;
  const upNext = () => (played.find((round) => !hasEntries(round.cells)) ?? played.at(-1))?.id ?? "end";
  const [open, setOpen] = useState<string>(() => only ? "" : upNext());
  const [spot, setSpot] = useState<Spot | null>(null);
  const [text, setText] = useState("");
  const [fresh, setFresh] = useState(true);
  const spotRef = useRef<HTMLButtonElement>(null);
  const roundCount = played.length;
  const [lastCount, setLastCount] = useState(roundCount);
  if (roundCount !== lastCount) {
    setLastCount(roundCount);
    if (roundCount > lastCount && !only) setOpen(played.at(-1)!.id);
  }

  useEffect(() => { if (spot) spotRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [spot]);

  const scores = new Map(seats.map((seat) => [seat.id, scoreSeat(game, seat.id)]));
  const leaders = leadingSeats(game);
  const sheetCells = (sheet: string): ScoreCells => sheet === "end" ? game.end : rounds.find((round) => round.id === sheet)?.cells ?? {};
  const sheetName = (sheet: string) => sheet === "end" ? (played.length ? "End of game" : "") : `${settings.roundName} ${rounds.findIndex((round) => round.id === sheet) + 1}`;
  const rowsOf = (sheet: string) => sheet === "end" ? rows.end : rows.round;
  const change = (sheet: string, row: ScoreRow, seat: string, value: number | boolean | undefined) => onChange((current) => sheet === "end"
    ? { ...current, end: setCell(current.end, row, seat, value) }
    : { ...current, rounds: current.rounds.map((round) => round.id === sheet ? { ...round, cells: setCell(round.cells, row, seat, value) } : round) });

  const choose = (next: Spot | null) => {
    setSpot(next);
    const value = next ? sheetCells(next.sheet)[next.row]?.[next.seat] : undefined;
    setText(typeof value === "number" ? String(value) : "");
    setFresh(true);
  };
  const spotRow = spot && settings.rows.find((row) => row.id === spot.row);
  const spotSeat = spot && seats.find((seat) => seat.id === spot.seat);
  const press = (key: string) => {
    if (!spot || !spotRow) return;
    const next = pressKey(text, key, fresh, readEntry(text) ?? 0);
    setText(next); setFresh(false);
    change(spot.sheet, spotRow, spot.seat, readEntry(next));
  };
  const step = (direction: 1 | -1 = 1) => {
    if (!spot) return;
    const order = rowsOf(spot.sheet).filter(typed).flatMap((row) => seats.map((seat) => ({ sheet: spot.sheet, row: row.id, seat: seat.id })));
    const next = order[order.findIndex((entry) => entry.row === spot.row && entry.seat === spot.seat) + direction] ?? null;
    choose(next);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!spot || event.metaKey || event.ctrlKey || event.altKey) return;
    const onPad = (event.target as HTMLElement).closest("[data-pad-key]");
    const key = event.key;
    if (/^[\d.]$/.test(key)) press(key);
    else if (key === "+") press("plus");
    else if (key === "-") { if (/\d$/.test(text) && !fresh) { setText(`${text}-`); } else press("sign"); }
    else if (key === "Backspace" || key === "Delete") press("back");
    else if (key === "ArrowUp") press("+1");
    else if (key === "ArrowDown") press("-1");
    else if (key === "ArrowRight") step();
    else if (key === "ArrowLeft") step(-1);
    else if (key === "Enter" && !onPad) step();
    else if (key === "Escape") choose(null);
    else return;
    event.preventDefault();
  };

  const cell = (sheet: string, row: ScoreRow, seat: Seat, total?: number) => {
    const value = sheetCells(sheet)[row.id]?.[seat.id];
    const name = [seat.name, sheetName(sheet), row.label].filter(Boolean).join(", ");
    if (row.kind === "auto") {
      const score = scores.get(seat.id)!;
      const earned = (sheet === "end" ? score.earned.end : score.earned.rounds[rounds.findIndex((round) => round.id === sheet)])?.has(row.id);
      return <output aria-label={name} className={cn("block text-center font-headline text-lg font-bold tabular-nums", !earned && "font-medium text-muted-foreground")}>{earned ? signed(row.points ?? 0) : "–"}</output>;
    }
    if (!typed(row)) {
      const on = value === true;
      return <button type="button" disabled={disabled} aria-pressed={on} aria-label={name} onClick={() => { choose(null); change(sheet, row, seat.id, !on); }} className={cn(box, "text-base text-muted-foreground/70", on && "border-primary bg-primary text-primary-foreground")}>{on ? <Check aria-hidden className="h-5 w-5" /> : row.kind === "bonus" ? signed(row.points ?? 0) : `×${row.points}`}</button>;
    }
    const active = spot?.sheet === sheet && spot.row === row.id && spot.seat === seat.id;
    const worth = total ?? (row.kind === "points" ? rowPoints(row, value) : undefined);
    return <button ref={active ? spotRef : undefined} type="button" disabled={disabled} aria-pressed={active} aria-label={`${name}: ${value ?? "blank"}`} onClick={() => choose(active ? null : { sheet, row: row.id, seat: seat.id })} className={cn(box, active && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}>
      {row.kind === "multiplier" && value !== undefined && "×"}{typeof value === "number" ? minus(value) : <span aria-hidden className="text-muted-foreground/50">·</span>}
      {typeof value === "number" && worth !== undefined && worth !== value && <span className="mt-1 text-[11px] font-medium text-muted-foreground">{signed(worth)}</span>}
    </button>;
  };
  const line = (sheet: string, row: ScoreRow) => <tr key={`${sheet}-${row.id}`}>
    <th scope="row" className={cn(side, "py-1 font-normal")}><span className="block break-words text-sm font-medium leading-tight">{row.label}</span>{describeRow(row, settings.rows) !== "Counts as typed" && <span className="mt-0.5 hidden text-xs leading-tight text-muted-foreground sm:block">{describeRow(row, settings.rows)}</span>}</th>
    {seats.map((seat) => <td key={seat.id} className="p-0.5 sm:p-1">{cell(sheet, row, seat)}</td>)}
  </tr>;
  const heading = (sheet: string, note?: string) => <button type="button" aria-expanded={open === sheet} onClick={() => { choose(null); setOpen(open === sheet ? "" : sheet); }} className="flex min-h-12 w-full items-center gap-1 rounded-md text-left font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"><ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open !== sheet && "-rotate-90")} /><span className="min-w-0 break-words leading-tight">{sheetName(sheet)}{note && <strong className="ml-1.5 whitespace-nowrap rounded bg-gold px-1 text-sm text-gold-foreground">{note}</strong>}</span></button>;
  const subtotal = (value: number, dim: boolean) => <span className={cn("block text-center font-headline text-lg font-bold tabular-nums", dim && "font-medium text-muted-foreground/60")}>{minus(value)}</span>;

  return <div onKeyDown={onKeyDown}>
    <div className={cn("overflow-auto rounded-xl bg-card", spot ? "max-h-[max(12rem,calc(100dvh-27rem))] md:max-h-none" : "max-h-[calc(100dvh-15rem)] md:max-h-none")}>
      <table aria-label={label} className="w-full border-separate border-spacing-0 pb-2 pr-1 sm:pr-3">
        <thead className="sticky top-0 z-20"><tr>
          <th className={cn(side, "z-30 border-b py-3")}><span className="text-sm font-medium text-muted-foreground">Total</span></th>
          {seats.map((seat) => <th key={seat.id} scope="col" className={cn("min-w-[3.75rem] max-w-28 border-b bg-card px-0.5 py-3 text-center", leaders.has(seat.id) && "shadow-[inset_0_-3px_0_hsl(var(--gold))]")}>
            <span className="flex items-center justify-center gap-1 text-sm font-medium">{settings.scoring === "players" && <Meeple id={seat.id} className="hidden h-5 w-5 sm:block" />}<span className="truncate">{seat.name}</span>{leaders.has(seat.id) && <Crown aria-label="In front" className="h-4 w-4 shrink-0 fill-gold text-gold" />}</span>
            <output aria-label={`${seat.name}'s total`} className="block font-headline text-2xl font-extrabold tabular-nums tracking-[-0.02em]">{minus(scores.get(seat.id)!.total)}</output>
          </th>)}
        </tr></thead>
        <tbody>
          {played.map((round, index) => {
            const expanded = open === round.id;
            return <Fragment key={round.id}>
              <tr><th scope="row" className={cn(side, "py-1")}>{heading(round.id, round.multiplier === 1 ? undefined : `×${round.multiplier}`)}</th>
                {seats.map((seat) => { const score = scores.get(seat.id)!.rounds[index]!; return <td key={seat.id} className="p-0.5 sm:p-1">{only ? cell(round.id, only, seat, score) : subtotal(score, !hasEntries(round.cells))}</td>; })}</tr>
              {expanded && !only && rows.round.map((row) => line(round.id, row))}
              {expanded && <tr><td colSpan={seats.length + 1} className="border-b pb-3 pt-1"><div className="sticky left-3 ml-3 flex w-fit items-center gap-3">
                <label className="flex items-center gap-2 text-sm">This {settings.roundName.toLocaleLowerCase()} counts<select disabled={disabled} className="h-10 rounded-md border border-input bg-card px-2" value={round.multiplier} onChange={(event) => onChange((current) => ({ ...current, rounds: current.rounds.map((entry) => entry.id === round.id ? { ...entry, multiplier: Number(event.target.value) } : entry) }))}>{[...new Set([...FACTORS, round.multiplier])].sort((a, b) => a - b).map((factor) => <option key={factor} value={factor}>×{factor}</option>)}</select></label>
                {settings.rounds === "open" && rounds.length > 1 && index === rounds.length - 1 && <Button type="button" variant="ghost" size="sm" disabled={disabled || hasEntries(round.cells)} title={hasEntries(round.cells) ? "Clear its scores first" : undefined} onClick={() => onChange((current) => ({ ...current, rounds: current.rounds.filter((entry) => entry.id !== round.id) }))}><Trash2 aria-hidden />Remove</Button>}
              </div></td></tr>}
            </Fragment>;
          })}
          {rows.end.length > 0 && <>
            {played.length > 0 && <tr><th scope="row" className={cn(side, "py-1")}>{heading("end")}</th>{seats.map((seat) => <td key={seat.id} className="p-0.5 sm:p-1">{subtotal(scores.get(seat.id)!.end, !hasEntries(game.end))}</td>)}</tr>}
            {(!played.length || open === "end") && rows.end.map((row) => line("end", row))}
          </>}
        </tbody>
      </table>
    </div>
    {spot && spotRow && spotSeat && <Keypad title={[spotSeat.name, sheetName(spot.sheet), spotRow.label].filter(Boolean).join(", ")} text={text} onKey={press} onNext={() => step()} onClose={() => choose(null)} />}
  </div>;
}
