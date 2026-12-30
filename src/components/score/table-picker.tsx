"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { seatPlayers } from "@/lib/score-pad";
import { cn } from "@/lib/utils";
import type { LiveScore, ScoreSettings } from "@/schemas/score-pad";
import type { HouseholdPlayer } from "@/services/player-service";

export type Table = Pick<LiveScore, "players" | "seats">;
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const keyFor = (playerId: string) => /^[A-Za-z0-9_-]{1,64}$/.test(playerId) ? playerId : crypto.randomUUID();

/** Who is playing, and on which team when the game has them. */
export function TablePicker({ known, table, scoring, onChange }: { known: HouseholdPlayer[]; table: Table; scoring: ScoreSettings["scoring"]; onChange: (table: Table) => void }) {
  const [name, setName] = useState("");
  const { players, seats } = table;
  const setPlayers = (next: LiveScore["players"]) => onChange({ players: next, seats: seatPlayers(scoring, next, seats) });
  const setSeats = (next: LiveScore["seats"]) => onChange({ players, seats: next });
  const add = (label: string) => {
    const trimmed = label.trim();
    if (!trimmed || players.some((player) => sameName(player.name, trimmed))) { setName(""); return; }
    const match = known.find((player) => sameName(player.displayName, trimmed));
    setPlayers([...players, match ? { key: keyFor(match.id), playerId: match.id, name: match.displayName } : { key: crypto.randomUUID(), name: trimmed }]);
    setName("");
  };
  const teamOf = (key: string) => seats.find((seat) => seat.players.includes(key))?.id ?? "";
  return <div className="space-y-4">
    <ul className="flex flex-wrap gap-2">
      {known.map((player) => { const chosen = players.some((entry) => entry.playerId === player.id); return <li key={player.id}><button type="button" aria-pressed={chosen} onClick={() => chosen ? setPlayers(players.filter((entry) => entry.playerId !== player.id)) : add(player.displayName)} className={cn("flex h-11 items-center gap-2 rounded-md border border-input bg-card pl-2 pr-3.5 font-medium transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", chosen && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}><Meeple id={player.id} className="h-6 w-6" />{player.displayName}</button></li>; })}
      {players.filter((player) => !player.playerId).map((player) => <li key={player.key}><button type="button" aria-label={`Remove ${player.name}`} onClick={() => setPlayers(players.filter((entry) => entry.key !== player.key))} className="flex h-11 items-center gap-2 rounded-md border border-primary bg-secondary pl-2 pr-2.5 font-medium shadow-[inset_0_0_0_1px_hsl(var(--primary))]"><Meeple id={player.key} className="h-6 w-6" />{player.name}<X aria-hidden className="h-4 w-4" /></button></li>)}
    </ul>
    <div className="flex max-w-sm gap-2"><Input aria-label="New player's name" placeholder="Someone new" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(name); } }} className="h-11 bg-card" /><Button type="button" variant="outline" className="h-11 bg-card" onClick={() => add(name)}><Plus aria-hidden />Add</Button></div>
    {scoring === "teams" && players.length > 0 && <div className="space-y-3 rounded-xl bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">{seats.map((seat, index) => <div key={seat.id} className="flex"><Input aria-label={`Name of team ${index + 1}`} maxLength={40} value={seat.name} onChange={(event) => setSeats(seats.map((other) => other.id === seat.id ? { ...other, name: event.target.value } : other))} className="h-11 w-32" />{seats.length > 2 && !seat.players.length && <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${seat.name}`} onClick={() => setSeats(seats.filter((other) => other.id !== seat.id))}><X aria-hidden /></Button>}</div>)}
        {seats.length < 10 && <Button type="button" variant="outline" onClick={() => { const number = Math.max(...seats.map((seat) => Number(seat.id.slice(4)) || 0)) + 1; setSeats([...seats, { id: `team${number}`, name: `Team ${number}`, players: [] }]); }}><Plus aria-hidden />Team</Button>}</div>
      <ul className="divide-y">{players.map((player) => <li key={player.key} className="flex min-h-14 items-center gap-3 py-1.5"><Meeple id={player.playerId ?? player.key} className="h-6 w-6" /><span className="min-w-0 flex-1 truncate font-medium">{player.name}</span><select aria-label={`${player.name}'s team`} className="h-11 max-w-[50%] rounded-md border border-input bg-card px-2" value={teamOf(player.key)} onChange={(event) => setSeats(seats.map((seat) => ({ ...seat, players: [...seat.players.filter((key) => key !== player.key), ...(seat.id === event.target.value ? [player.key] : [])] })))}>{seats.map((seat) => <option key={seat.id} value={seat.id}>{seat.name}</option>)}</select></li>)}</ul>
    </div>}
  </div>;
}

/** What still has to be fixed before these people can play this game, if anything. */
export function tableProblem(table: Table, game: { name: string; ownershipScope: string; ownerUserId?: string | null; ownerDisplayName?: string | null } | undefined, known: HouseholdPlayer[]): string {
  if (!table.players.length) return "Add at least one player.";
  if (table.seats.some((seat) => !seat.name.trim())) return "Give every team a name.";
  if (table.seats.some((seat) => !seat.players.length)) return "Put at least one player on every team.";
  if (game?.ownershipScope !== "personal") return "";
  const owner = known.find((player) => player.linkedUserId === game.ownerUserId);
  return table.players.some((player) => player.playerId && player.playerId === owner?.id) ? "" : `${game.name} is ${game.ownerDisplayName ?? "someone"}'s own copy, so add ${owner?.displayName ?? "their linked player"} to the table.`;
}
