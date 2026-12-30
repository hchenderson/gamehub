"use client";

import { useState } from "react";
import { Crown } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Segments } from "@/components/score/settings-editor";
import { toPlaySession, totalScore, winnerKeys, type PlayDraft } from "@/lib/play-draft";
import { cn } from "@/lib/utils";
import { playSessionInputSchema } from "@/schemas/domain";
import type { AddPlaySessionData } from "@/services/play-session-service";
import type { Tournament } from "@/services/tournament-service";

/** The last look before a game joins the play log. Everything is already filled in from the pad. */
export function FinishGame({ initial, tournaments, onSave, onClose }: { initial: PlayDraft; tournaments: Tournament[]; /** Resolves to a problem to show, or nothing once saved. */ onSave: (play: AddPlaySessionData) => Promise<string | void>; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (change: Partial<PlayDraft>) => { setError(""); setDraft({ ...draft, ...change }); };
  const winners = winnerKeys(draft);
  const ranked = [...draft.players].sort((a, b) => Number(winners.has(b.key)) - Number(winners.has(a.key)) || (totalScore(draft, a) - totalScore(draft, b)) * (draft.lowestWins ? 1 : -1));
  const save = async () => {
    if (draft.cooperative && !draft.outcome) { setError("Say whether the table won or lost."); return; }
    if (!winners.size && !draft.cooperative) { setError("Tap a crown to say who won."); return; }
    if (!Number(draft.playTime)) { setError("Enter how many minutes you played."); return; }
    const play = toPlaySession(draft);
    const checked = playSessionInputSchema.safeParse(play);
    if (!checked.success) { setError(checked.error.issues[0]?.message ?? "Check the details and try again."); return; }
    setSaving(true);
    const problem = await onSave(play);
    if (problem) { setError(problem); setSaving(false); }
  };
  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}><DialogContent className="max-h-[92dvh] overflow-y-auto">
    <DialogHeader><DialogTitle className="text-2xl font-extrabold">Final scores</DialogTitle><DialogDescription>Saving adds this game to the play log.</DialogDescription></DialogHeader>
    {draft.cooperative && <Segments label="Result" value={draft.outcome} onChange={(outcome) => update({ outcome })} options={[["win", "We won"], ["loss", "We lost"], ["draw", "Draw"]]} />}
    <ul className="divide-y rounded-xl bg-card px-3">{ranked.map((player) => <li key={player.key} className="flex min-h-14 items-center gap-3 py-1.5"><Meeple id={player.playerId ?? player.key} className="h-6 w-6" /><span className="min-w-0 flex-1"><span className={cn("block truncate", winners.has(player.key) && "font-semibold")}>{player.name}</span>{player.team && <span className="block truncate text-sm text-muted-foreground">{player.team}</span>}</span>
      <span className="font-headline text-xl font-bold tabular-nums">{totalScore(draft, player)}</span>
      {!draft.cooperative && <button type="button" aria-pressed={winners.has(player.key)} aria-label={`${player.name} won`} onClick={() => update({ winnersChosen: true, players: draft.players.map((other) => ({ ...other, isWinner: (other.key === player.key || (player.team !== "" && other.team === player.team)) ? !winners.has(player.key) : winners.has(other.key) })) })} className={cn("flex h-11 w-11 items-center justify-center rounded-md border border-input text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring", winners.has(player.key) && "border-gold bg-gold text-gold-foreground")}><Crown aria-hidden className={cn("h-5 w-5", winners.has(player.key) && "fill-current")} /></button>}
    </li>)}</ul>
    <Field id="finish-minutes" label="Minutes played"><Input id="finish-minutes" inputMode="numeric" value={draft.playTime} onChange={(event) => update({ playTime: event.target.value.replace(/\D/g, "") })} className="h-11 bg-card" /></Field>
    {tournaments.length > 0 && !draft.cooperative && <Field id="finish-tournament" label="Part of a tournament?"><select id="finish-tournament" className={selectClass} value={draft.tournamentId} onChange={(event) => update({ tournamentId: event.target.value })}><option value="">No</option>{tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}</select></Field>}
    <Field id="finish-notes" label="Notes"><Textarea id="finish-notes" rows={2} maxLength={4000} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} className="bg-card" /></Field>
    <FormError>{error}</FormError>
    <Button className="h-12 text-base" disabled={saving} onClick={save}>{saving ? "Saving…" : "Finish and log this play"}</Button>
    <Button variant="ghost" disabled={saving} onClick={onClose}>Back to the pad</Button>
  </DialogContent></Dialog>;
}
