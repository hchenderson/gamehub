"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, errorText } from "@/lib/utils";
import type { Game } from "@/services/game-service";
import type { HouseholdPlayer } from "@/services/player-service";
import { addTournament, deleteTournamentAction, editTournamentAction, type Tournament, type TournamentTemplate } from "@/services/tournament-service";

const FORMATS: Array<[Tournament["format"], string, string]> = [
  ["leaderboard", "Most wins", "Log plays as usual and count who wins."],
  ["round-robin", "Everyone plays everyone", "One match for every pair."],
  ["single-elimination", "Knockout", "Lose once and you're out."],
];
const toggle = (list: string[], id: string) => list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];

/** Sets up a tournament, or edits one when `tournament` is given. */
export function TournamentDialog({ tournament, games, players, templates = [], canRemove = false }: { tournament?: Tournament; games: Game[]; players: HouseholdPlayer[]; templates?: TournamentTemplate[]; canRemove?: boolean }) {
  const router = useRouter();
  const start = () => ({ name: tournament?.name ?? "", format: tournament?.format ?? "leaderboard" as Tournament["format"], gameIds: tournament?.gameIds ?? [], playerIds: tournament?.playerIds ?? [], winPoints: tournament?.winPoints ?? 3, drawPoints: tournament?.drawPoints ?? 1, lossPoints: tournament?.lossPoints ?? 0 });
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(start);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const set = (change: Partial<typeof fields>) => { setError(""); setFields((current) => ({ ...current, ...change })); };

  const bracket = fields.format !== "leaderboard";
  const started = tournament?.matches.some((match) => Object.keys(match.scores ?? {}).length > 0) ?? false;
  const choices = games.filter((game) => fields.gameIds.includes(game.id) || (game.isPlayable && !(bracket && game.ownershipScope === "personal")));
  const nameOf = (id: string) => players.find((player) => player.id === id)?.displayName ?? tournament?.playerNames[tournament.playerIds.indexOf(id)] ?? "Player";
  const roster = [...players.map((player) => player.id), ...fields.playerIds.filter((id) => !players.some((player) => player.id === id))];
  const personal = games.filter((game) => fields.gameIds.includes(game.id) && game.ownershipScope === "personal");
  const missing = personal.filter((game) => !players.some((player) => player.linkedUserId === game.ownerUserId && fields.playerIds.includes(player.id)));

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = fields.name.trim().length < 3 ? "Give it a name of at least 3 letters."
      : !fields.gameIds.length ? "Pick at least one game."
      : fields.playerIds.length < 2 ? "Pick at least two players."
      : bracket && personal.length ? `${personal[0]!.name} is someone's own copy, so it only works with Most wins.`
      : missing.length ? `Add ${missing[0]!.ownerDisplayName ?? "the owner"}, who owns ${missing[0]!.name}.` : "";
    if (problem) { setError(problem); return; }
    startTransition(async () => {
      try {
        const data = { ...fields, name: fields.name.trim(), playerNames: fields.playerIds.map(nameOf) };
        if (tournament) { await editTournamentAction(tournament.id, data); setOpen(false); router.refresh(); }
        else { const id = await addTournament({ ...data, status: "Active" }); setOpen(false); router.push(`/tournaments/${id}`); }
      } catch (caught) { setError(errorText(caught, started ? "The changes weren't saved. Players and format are fixed once a match has a result." : "The tournament wasn't saved. Try again.")); }
    });
  };
  // The dialog closes before leaving the page: unmounting it while open would leave the page unclickable.
  const remove = () => {
    if (!tournament) return;
    setOpen(false);
    startTransition(async () => {
      try { await deleteTournamentAction(tournament.id); router.push("/tournaments"); }
      catch (caught) { setOpen(true); setError(errorText(caught, "The tournament wasn't removed. Try again.")); }
    });
  };

  return <Dialog open={open} onOpenChange={(next) => { if (next) { setFields(start()); setError(""); } setOpen(next); }}>
    <DialogTrigger asChild><Button variant={tournament ? "outline" : "default"}>{tournament ? "Edit" : "New tournament"}</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{tournament ? `Edit ${tournament.name}` : "New tournament"}</DialogTitle><DialogDescription>{started ? "Results are in, so the players are fixed." : "Pick the games, the players and how you'll settle it."}</DialogDescription></DialogHeader>
      <form onSubmit={save} noValidate className="min-w-0 space-y-6">
        {!tournament && templates.length > 0 && <div className="space-y-1.5"><Label htmlFor="tournament-template">Start from a template</Label><select id="tournament-template" className="h-11 w-full rounded-md border border-input bg-card px-3" defaultValue="" onChange={(event) => { const template = templates.find((entry) => entry.id === event.target.value); if (template) set({ gameIds: template.gameIds, format: template.format, winPoints: template.winPoints, drawPoints: template.drawPoints, lossPoints: template.lossPoints }); }}><option value="">None</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></div>}
        <div className="space-y-1.5"><Label htmlFor="tournament-name">Name</Label><Input id="tournament-name" maxLength={120} className="h-11" placeholder="Winter Cup" value={fields.name} onChange={(event) => set({ name: event.target.value })} /></div>
        {!tournament && <fieldset><legend className="mb-1.5 text-sm font-medium">How do you win it?</legend><div className="grid gap-2 sm:grid-cols-3">{FORMATS.map(([format, label, text]) => <button key={format} type="button" aria-pressed={fields.format === format} onClick={() => set({ format })} className={cn("rounded-md border border-input bg-card p-3 text-left hover:border-primary", fields.format === format && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}><span className="block font-semibold leading-snug">{label}</span><span className="mt-1 block text-sm text-muted-foreground">{text}</span></button>)}</div></fieldset>}
        <fieldset className="min-w-0"><legend className="mb-1.5 text-sm font-medium">Games{fields.gameIds.length > 0 && `, ${fields.gameIds.length} picked`}</legend><ul className="grid max-h-64 grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-3 overflow-y-auto p-2">{choices.map((game) => { const chosen = fields.gameIds.includes(game.id); return <li key={game.id}><button type="button" aria-label={game.name} aria-pressed={chosen} onClick={() => set({ gameIds: toggle(fields.gameIds, game.id) })} className={cn("block w-full rounded-[5px] opacity-60 transition-opacity hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", chosen && "opacity-100 ring-[3px] ring-primary ring-offset-2 ring-offset-background")}><GameBox game={game} /></button></li>; })}</ul></fieldset>
        <fieldset disabled={started}><legend className="mb-1.5 text-sm font-medium">Players{fields.playerIds.length > 0 && `, ${fields.playerIds.length} in`}</legend><div className="flex flex-wrap gap-2">{roster.map((id) => { const chosen = fields.playerIds.includes(id); return <button key={id} type="button" aria-pressed={chosen} onClick={() => set({ playerIds: toggle(fields.playerIds, id) })} className={cn("flex h-11 items-center gap-2 rounded-md border border-input bg-card pl-2 pr-3.5 font-medium hover:border-primary disabled:opacity-60", chosen && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}><Meeple id={id} className="h-6 w-6" />{nameOf(id)}</button>; })}</div></fieldset>
        {fields.format === "round-robin" && !tournament && <fieldset><legend className="mb-1.5 text-sm font-medium">Points per match</legend><div className="grid max-w-sm grid-cols-3 gap-3">{([["winPoints", "Win"], ["drawPoints", "Draw"], ["lossPoints", "Loss"]] as const).map(([name, label]) => <div key={name} className="space-y-1"><Label htmlFor={`tournament-${name}`} className="font-normal text-muted-foreground">{label}</Label><Input id={`tournament-${name}`} inputMode="numeric" className="h-11 tabular-nums" value={fields[name]} onChange={(event) => set({ [name]: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) })} /></div>)}</div></fieldset>}
        {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t pt-4"><Button type="submit" disabled={pending}>{pending ? "Saving…" : tournament ? "Save changes" : "Start tournament"}</Button>{tournament && canRemove && <ConfirmButton type="button" variant="ghost" className="text-destructive" disabled={pending} title={`Remove ${tournament.name}?`} description="It leaves your tournament list. The plays logged for it stay in the history." action="Remove tournament" onConfirm={remove}>Remove tournament</ConfirmButton>}</div>
      </form>
    </DialogContent>
  </Dialog>;
}
