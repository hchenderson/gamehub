"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Star } from "lucide-react";
import { GameBox, range } from "@/components/games/game-box";
import { PlayDate } from "@/components/play-date";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { suggestGames, type SuggestionCriteria } from "@/lib/calculations/suggestions";
import type { Game } from "@/services/game-service";

const TIMES = [30, 60, 90, 120, 180, 240];

export function SuggestionPicker({ games, sessions }: { games: Game[]; sessions: Array<{ gameId: string; playedAt: string }> }) {
  const [criteria, setCriteria] = useState<SuggestionCriteria>({ players: 4, minutes: 90, mechanic: "", favoritesOnly: false, order: "least-recent" });
  const set = (change: Partial<SuggestionCriteria>) => setCriteria((current) => ({ ...current, ...change }));
  const lastPlayed = useMemo(() => new Map(sessions.map((session) => [session.gameId, session.playedAt])), [sessions]);
  const [top, ...others] = useMemo(() => suggestGames(games, lastPlayed, criteria), [games, lastPlayed, criteria]);
  const history = (game: Game) => { const iso = lastPlayed.get(game.id); return iso ? <>Last played <PlayDate iso={iso} /></> : "Never played"; };

  return <div className="space-y-10">
    <section aria-label="Your evening" className="grid gap-x-10 gap-y-6 rounded-xl bg-card p-5 md:grid-cols-[auto_1fr] md:p-7">
      <div><p className="mb-2 font-semibold" id="how-many">How many of you?</p><div className="flex items-center gap-2" role="group" aria-labelledby="how-many"><Button size="icon" variant="outline" aria-label="One fewer player" disabled={criteria.players <= 1} onClick={() => set({ players: criteria.players - 1 })}><Minus /></Button><output className="w-16 text-center font-headline text-5xl font-extrabold tabular-nums">{criteria.players}</output><Button size="icon" variant="outline" aria-label="One more player" disabled={criteria.players >= 30} onClick={() => set({ players: criteria.players + 1 })}><Plus /></Button></div></div>
      <div><p className="mb-2 font-semibold" id="how-long">How long have you got?</p><div className="flex flex-wrap gap-2" role="group" aria-labelledby="how-long">{TIMES.map((minutes) => <Button key={minutes} variant={criteria.minutes === minutes ? "default" : "outline"} aria-pressed={criteria.minutes === minutes} onClick={() => set({ minutes })}>{minutes < 60 ? `${minutes} min` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`}</Button>)}</div></div>
      <div className="flex flex-wrap items-end gap-3 border-t pt-5 md:col-span-2">
        <div className="space-y-1.5"><Label htmlFor="mechanic">Kind of game</Label><Input id="mechanic" className="h-11" placeholder="Any" value={criteria.mechanic} onChange={(event) => set({ mechanic: event.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="order">Start with</Label><select id="order" className="block h-11 rounded-md border border-input bg-card px-3" value={criteria.order} onChange={(event) => set({ order: event.target.value as SuggestionCriteria["order"] })}><option value="least-recent">Not played in a while</option><option value="most-recent">Played recently</option></select></div>
        <Button variant={criteria.favoritesOnly ? "default" : "outline"} aria-pressed={criteria.favoritesOnly} onClick={() => set({ favoritesOnly: !criteria.favoritesOnly })}><Star aria-hidden />Favorites only</Button>
      </div>
    </section>

    {top ? <section aria-labelledby="top-pick" className="grid grid-cols-[7rem_1fr] items-center gap-5 sm:grid-cols-[12rem_1fr] md:gap-10">
      <GameBox game={top} />
      <div><p className="text-muted-foreground">How about</p><h2 id="top-pick" className="text-3xl font-extrabold leading-tight tracking-[-0.03em] md:text-5xl">{top.name}</h2><p className="mt-2 text-muted-foreground">{top.gameMechanic}, {range(top.minTime, top.maxTime)} minutes. {history(top)}.</p>{top.ownershipScope === "personal" && <p className="mt-1 font-medium">{top.ownerDisplayName ?? "The owner"} has to play.</p>}
        <div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link href={`/log-play?game=${top.id}`}>We played it</Link></Button><Button asChild variant="outline"><Link href={`/games/${top.id}`}>Look at it</Link></Button></div></div>
    </section> : <p role="status" className="rounded-xl bg-card p-8 text-muted-foreground">Nothing on your shelf fits {criteria.players} {criteria.players === 1 ? "player" : "players"} in {criteria.minutes} minutes. Try more time or another kind of game.</p>}

    {others.length > 0 && <section aria-labelledby="also"><h2 id="also" className="mb-4 text-xl font-bold">{others.length} more that fit</h2><ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">{others.map((game) => <li key={game.id}><Link href={`/games/${game.id}`} aria-label={game.name} className="block transition-transform hover:-translate-y-1"><GameBox game={game} details={game} /></Link><p className="mt-1.5 text-sm text-muted-foreground">{history(game)}</p>{game.ownershipScope === "personal" && <p className="text-sm font-medium">{game.ownerDisplayName ?? "The owner"} has to play</p>}</li>)}</ul></section>}
  </div>;
}
