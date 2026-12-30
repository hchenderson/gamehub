"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { SettingsEditor } from "@/components/score/settings-editor";
import { TablePicker, tableProblem, type Table } from "@/components/score/table-picker";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { describeSettings, seatPlayers, startingRounds, STARTERS } from "@/lib/score-pad";
import { errorText } from "@/lib/utils";
import { liveScoreSchema, scoreSettingsSchema, type ScoreSettings } from "@/schemas/score-pad";
import type { Game } from "@/services/game-service";
import type { HouseholdPlayer } from "@/services/player-service";
import { startLiveGameAction, type ScoreTemplate } from "@/services/score-pad-service";

interface Pad { id: string; name: string; settings: ScoreSettings }

export function NewGame({ games, players, templates, initialGameId, initialTemplateId }: { games: Game[]; players: HouseholdPlayer[]; templates: ScoreTemplate[]; initialGameId?: string; initialTemplateId?: string }) {
  const router = useRouter();
  const forGame = (id: string) => templates.find((template) => template.gameId === id);
  const opening = templates.find((template) => template.id === initialTemplateId);
  const firstGame = initialGameId ?? (games.some((game) => game.id === opening?.gameId && game.isPlayable) ? opening!.gameId! : "");
  const [liveId] = useState(() => crypto.randomUUID());
  const [gameId, setGameId] = useState(firstGame);
  const [search, setSearch] = useState("");
  const [pad, setPad] = useState<Pad>(() => opening ?? forGame(firstGame) ?? STARTERS[0]!);
  const [adjusting, setAdjusting] = useState(false);
  const [table, setTable] = useState<Table>({ players: [], seats: [] });
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  const game = games.find((candidate) => candidate.id === gameId);
  const visible = games.filter((candidate) => candidate.isPlayable && candidate.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const choosePad = (next: Pad) => {
    setError(""); setPad(next);
    setTable((current) => ({ ...current, seats: seatPlayers(next.settings.scoring, current.players, current.seats) }));
  };
  const chooseGame = (id: string) => { setError(""); setGameId(id); const own = forGame(id); if (own && !adjusting) choosePad(own); };
  const mine = [...templates].sort((a, b) => Number(b.gameId === gameId) - Number(a.gameId === gameId));
  const choices: Array<{ title: string; pads: Array<Pad & { note?: string }> }> = [
    { title: "Your templates", pads: mine.map((template) => ({ ...template, note: games.find((candidate) => candidate.id === template.gameId)?.name })) },
    { title: "Start from scratch", pads: STARTERS },
  ].filter((group) => group.pads.length);

  const start = async () => {
    if (!game) { setError("Choose the game you're playing."); return; }
    const settings = scoreSettingsSchema.safeParse(pad.settings);
    if (!settings.success) { setAdjusting(true); setError(settings.error.issues[0]?.message ?? "Check the scoring."); return; }
    const problem = tableProblem(table, game, players);
    if (problem) { setError(problem); return; }
    const now = new Date().toISOString();
    const live = liveScoreSchema.safeParse({ gameId, settings: settings.data, ...table, rounds: startingRounds(settings.data), end: {}, startedAt: now, playedMinutes: 0, resumedAt: now });
    if (!live.success) { setError(live.error.issues[0]?.message ?? "Check the details and try again."); return; }
    setStarting(true);
    try { await startLiveGameAction(liveId, live.data); router.push(`/score/${liveId}`); }
    catch (caught) { setError(errorText(caught, "The game didn't start. Check your connection and try again.")); setStarting(false); }
  };

  return <div className="max-w-3xl space-y-10">
    <section aria-label="What are you playing?"><div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">What are you playing?</h2>{game && <Button variant="outline" size="sm" onClick={() => setGameId("")}>Change game</Button>}</div>
      {game ? <div className="flex items-center gap-4 rounded-xl bg-card p-4"><GameBox game={game} className="w-16" /><p className="font-headline text-2xl font-extrabold tracking-[-0.02em]">{game.name}</p></div> : <>
        <div className="relative mb-4"><Search aria-hidden className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Search games" placeholder="Search games" value={search} onChange={(event) => setSearch(event.target.value)} className="h-12 bg-card pl-11 text-base" /></div>
        <ul className="grid max-h-[24rem] grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-3 overflow-y-auto p-1">{visible.map((candidate) => <li key={candidate.id}><button type="button" aria-label={candidate.name} onClick={() => chooseGame(candidate.id)} className="block w-full rounded-md transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><GameBox game={candidate} /></button></li>)}</ul>
        {!visible.length && <p className="text-muted-foreground">No available game matches that.</p>}
      </>}
    </section>

    <section aria-label="How is it scored?"><div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">How is it scored?</h2><Button variant="outline" size="sm" aria-expanded={adjusting} onClick={() => setAdjusting(!adjusting)}><SlidersHorizontal aria-hidden />{adjusting ? "Done adjusting" : "Adjust"}</Button></div>
      {adjusting ? <SettingsEditor settings={pad.settings} onChange={(settings) => choosePad({ ...pad, settings })} /> : <div className="space-y-5">{choices.map((group) => <div key={group.title}><h3 className="mb-2 text-sm font-medium text-muted-foreground">{group.title}</h3>
        <ul className="grid gap-2 sm:grid-cols-2">{group.pads.map((choice) => { const chosen = pad.id === choice.id; const settings = chosen ? pad.settings : choice.settings; return <li key={choice.id}><button type="button" aria-pressed={chosen} onClick={() => { if (!chosen) choosePad(choice); }} className="h-full min-h-16 w-full rounded-xl border border-transparent bg-card px-4 py-3 text-left hover:border-input focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:shadow-[inset_0_0_0_1px_hsl(var(--primary))]"><span className="block font-medium">{choice.name}</span><span className="block text-sm text-muted-foreground">{choice.note ? `${choice.note}. ` : ""}{describeSettings(settings)}</span></button></li>; })}</ul></div>)}</div>}
    </section>

    <section aria-label="Who's at the table?"><h2 className="mb-3 text-xl font-bold">Who&apos;s at the table?</h2><TablePicker known={players} table={table} scoring={pad.settings.scoring} onChange={(next) => { setError(""); setTable(next); }} /></section>

    <div className="space-y-4"><FormError>{error}</FormError><Button className="h-12 w-full text-base sm:w-64" disabled={starting} onClick={start}>{starting ? "Starting…" : "Start scoring"}</Button></div>
  </div>;
}
