"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Plus, Search, X } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { draftFromSession, toPlaySession, toPlayUpdate, totalScore, winnerKeys, type DraftPlayer, type Outcome, type PlayDraft } from "@/lib/play-draft";
import { cn, errorText } from "@/lib/utils";
import { playSessionInputSchema } from "@/schemas/domain";
import type { Game } from "@/services/game-service";
import { addPlaySession, deletePlaySessionAction, updatePlaySession, type PlaySession } from "@/services/play-session-service";
import type { HouseholdPlayer } from "@/services/player-service";
import type { Tournament } from "@/services/tournament-service";

interface PlayLoggerProps { games: Game[]; tournaments: Tournament[]; players: HouseholdPlayer[]; recentSession: PlaySession | null; draftKey: string; initialGameId?: string; /** Corrects this saved play instead of logging a new one. */ editing?: PlaySession }

const emptyDraft = (gameId = "", playTime = ""): PlayDraft => ({ requestId: crypto.randomUUID(), gameId, players: [], lowestWins: false, winnersChosen: false, cooperative: false, outcome: "", rounds: [], playTime, playedAt: "", tournamentId: "", notes: "" });
const newPlayer = (name: string, playerId?: string): DraftPlayer => ({ key: playerId ?? crypto.randomUUID(), playerId, name, score: "", isWinner: false, placement: "", team: "", role: "", faction: "" });
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const OUTCOMES: Array<[Outcome, string]> = [["win", "We won"], ["loss", "We lost"], ["draw", "Draw"]];
const fieldSelect = "h-11 w-full rounded-md border border-input bg-card px-3";

function Step({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return <section aria-label={title}><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2>{aside}</div>{children}</section>;
}

function OutcomePicker({ value, onChange, label }: { value: Outcome | ""; onChange: (value: Outcome) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex gap-2">{OUTCOMES.map(([outcome, text]) => <Button key={outcome} type="button" variant={value === outcome ? "default" : "outline"} aria-pressed={value === outcome} className="h-11 flex-1 bg-card aria-pressed:bg-primary" onClick={() => onChange(outcome)}>{text}</Button>)}</div>;
}

export function PlayLogger({ games, tournaments, players: householdPlayers, recentSession, draftKey, initialGameId, editing }: PlayLoggerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = useState<PlayDraft | null>(null);
  const [gameSearch, setGameSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const storageKey = `${draftKey}_v2`;
  const initialMinutes = String(games.find((candidate) => candidate.id === initialGameId)?.maxTime ?? "");

  // The draft lives in this browser, so it can only be restored after mounting.
  useEffect(() => {
    if (editing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft((current) => current ?? draftFromSession(editing));
      return;
    }
    let restored: PlayDraft | null = null;
    try { restored = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as PlayDraft | null; } catch { restored = null; }
    const next = restored?.requestId && Array.isArray(restored.players) ? { ...restored, ...(initialGameId ? { gameId: initialGameId, playTime: restored.playTime || initialMinutes } : {}) } : emptyDraft(initialGameId, initialMinutes);
    setDraft(next);
  }, [storageKey, initialGameId, initialMinutes, editing]);
  useEffect(() => { if (draft && !editing) window.localStorage.setItem(storageKey, JSON.stringify(draft)); }, [draft, storageKey, editing]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const visibleGames = useMemo(() => games.filter((game) => game.isPlayable && game.name.toLocaleLowerCase().includes(gameSearch.trim().toLocaleLowerCase())), [games, gameSearch]);

  if (!draft) return <div className="h-96 animate-pulse rounded-xl bg-muted" aria-label="Loading" role="status" />;

  const update = (change: Partial<PlayDraft>) => { setError(""); setDraft((current) => current && { ...current, ...change }); };
  const updatePlayer = (key: string, change: Partial<DraftPlayer>) => update({ players: draft.players.map((player) => player.key === key ? { ...player, ...change } : player) });
  const updateRound = (key: string, change: Partial<PlayDraft["rounds"][number]>) => update({ rounds: draft.rounds.map((round) => round.key === key ? { ...round, ...change } : round) });
  const game = games.find((candidate) => candidate.id === draft.gameId);
  const winners = winnerKeys(draft);
  const owner = game?.ownershipScope === "personal" ? householdPlayers.find((player) => player.linkedUserId === game.ownerUserId) : undefined;
  const sameTable = editing?.gameId === draft.gameId && editing.players.map((player) => player.playerId).sort().join() === draft.players.map((player) => player.playerId).sort().join();
  const ownerMissing = !sameTable && game?.ownershipScope === "personal" && !draft.players.some((player) => player.playerId && player.playerId === owner?.id);
  const eligibleTournaments = tournaments.filter((tournament) => tournament.gameIds.includes(draft.gameId));

  const addPlayer = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (draft.players.some((player) => sameName(player.name, trimmed))) { setError(`${trimmed} is already in this play.`); return; }
    const known = householdPlayers.find((player) => sameName(player.displayName, trimmed));
    update({ players: [...draft.players, newPlayer(known?.displayName ?? trimmed, known?.id)] });
    setNewName("");
  };
  const chooseWinner = (key: string) => update({
    winnersChosen: true,
    players: draft.players.map((player) => ({ ...player, isWinner: player.key === key ? !winners.has(key) : winners.has(player.key) })),
  });
  const addRound = () => update({ keepTotals: false, rounds: [...draft.rounds, { key: crypto.randomUUID(), label: `Round ${draft.rounds.length + 1}`, scores: {}, outcome: "" }] });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!game) { setError("Choose the game you played."); return; }
    if (!draft.players.length) { setError("Add at least one player."); return; }
    if (ownerMissing) { setError(`${game.name} is ${game.ownerDisplayName ?? "someone"}'s own copy, so add ${owner?.displayName ?? "their linked player"} to this play.`); return; }
    if (!draft.cooperative && !winners.size) { setError("Enter scores or tap a crown to say who won."); return; }
    if (draft.cooperative && !draft.outcome) { setError("Say whether the table won or lost."); return; }
    if (!Number(draft.playTime)) { setError("Enter how many minutes you played."); return; }
    const session = toPlaySession(draft);
    if (editing) delete session.clientRequestId;
    const checked = playSessionInputSchema.safeParse(session);
    if (!checked.success) { setError(checked.error.issues[0]?.message ?? "Check the details and try again."); return; }
    if (editing && reason.trim().length < 3) { setError("Say what you're correcting."); return; }
    if (!navigator.onLine) { setError(editing ? "You're offline. Save this once you're back online." : "You're offline. This play is kept on this device, so save it when you're back online."); return; }
    setSaving(true);
    try {
      if (editing) {
        await updatePlaySession(editing.id, toPlayUpdate(draft, editing, reason));
        toast({ title: "Play corrected" });
        router.push(`/games/${game.id}`);
        return;
      }
      await addPlaySession(session);
      window.localStorage.removeItem(storageKey);
      toast({ title: "Play saved", description: `${game.name} is in the history.` });
      router.push(`/games/${game.id}`);
    } catch (caught) {
      setError(errorText(caught, "The play wasn't saved. Your entries are still here, so try again."));
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deletePlaySessionAction(editing.id);
      toast({ title: "Play removed" });
      router.push(`/games/${editing.gameId}`);
    } catch (caught) {
      setError(errorText(caught, "The play wasn't removed. Try again."));
      setSaving(false);
    }
  };

  return <form onSubmit={save} noValidate className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[1fr_19rem]">
    <div className="min-w-0 space-y-10">
      <Step title="What did you play?" aside={game && <Button type="button" variant="outline" size="sm" onClick={() => update({ gameId: "", tournamentId: "" })}>Change game</Button>}>
        {game ? <div className="flex items-center gap-4 rounded-xl bg-card p-4"><GameBox game={game} className="w-20" /><div><p className="font-headline text-2xl font-extrabold tracking-[-0.02em]">{game.name}</p><p className="text-muted-foreground">{game.gameMechanic}</p>{ownerMissing && <p className="mt-1 text-sm font-medium">Add {owner?.displayName ?? `${game.ownerDisplayName ?? "the owner"}'s linked player`}: this is their own copy.</p>}</div></div> : <>
          <div className="relative mb-4"><Search aria-hidden className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Search games" placeholder="Search games" value={gameSearch} onChange={(event) => setGameSearch(event.target.value)} className="h-12 bg-card pl-11 text-base" /></div>
          <ul className="grid max-h-[26rem] grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-3 overflow-y-auto p-1">{visibleGames.map((candidate) => <li key={candidate.id}><button type="button" aria-label={candidate.name} className="block w-full rounded-md transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" onClick={() => update({ gameId: candidate.id, tournamentId: "", playTime: draft.playTime || String(candidate.maxTime) })}><GameBox game={candidate} /></button></li>)}</ul>
          {!visibleGames.length && <p className="text-muted-foreground">No available game matches that.</p>}
        </>}
      </Step>

      <Step title="Who was at the table?" aside={!editing && recentSession && !draft.players.length && <Button type="button" variant="outline" size="sm" onClick={() => update({ players: recentSession.players.filter((player) => householdPlayers.some((known) => known.id === player.playerId)).map((player) => newPlayer(player.name, player.playerId)) })}>Same group as last time</Button>}>
        <ul className="flex flex-wrap gap-2">{householdPlayers.map((player) => {
          const chosen = draft.players.some((entry) => entry.playerId === player.id);
          return <li key={player.id}><button type="button" aria-pressed={chosen} onClick={() => chosen ? update({ players: draft.players.filter((entry) => entry.playerId !== player.id) }) : addPlayer(player.displayName)} className={cn("flex h-11 items-center gap-2 rounded-md border border-input bg-card pl-2 pr-3.5 font-medium transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", chosen && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}><Meeple id={player.id} className="h-6 w-6" />{player.displayName}</button></li>;
        })}</ul>
        <div className="mt-3 flex max-w-sm gap-2"><Input aria-label="New player's name" placeholder="Someone new" maxLength={80} value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addPlayer(newName); } }} className="h-11 bg-card" /><Button type="button" variant="outline" className="h-11 bg-card" onClick={() => addPlayer(newName)}><Plus />Add</Button></div>
      </Step>

      {draft.players.length > 0 && <Step title="How did it end?" aside={<div role="group" aria-label="Type of game" className="flex rounded-lg bg-muted p-1">{[[false, "Against each other"], [true, "As a team"]].map(([value, text]) => <button key={String(text)} type="button" aria-pressed={draft.cooperative === value} onClick={() => update({ cooperative: value as boolean, tournamentId: value ? "" : draft.tournamentId })} className="min-h-9 rounded-md px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">{text}</button>)}</div>}>
        {draft.cooperative && <div className="mb-4"><OutcomePicker label="Result" value={draft.outcome} onChange={(outcome) => update({ outcome })} /></div>}
        <ul className="divide-y rounded-xl bg-card">{draft.players.map((player) => <li key={player.key} className="px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-3">
            <Meeple id={player.playerId ?? player.key} />
            <span className={cn("min-w-0 flex-1 truncate text-lg", winners.has(player.key) && "font-semibold")}>{player.name}</span>
            {draft.rounds.length ? <output aria-label={`${player.name}'s total`} className="w-20 text-right font-headline text-xl font-bold tabular-nums">{totalScore(draft, player)}</output>
              : <Input aria-label={`${player.name}'s score`} type="text" inputMode="numeric" placeholder="0" value={player.score} onChange={(event) => { if (/^-?\d*\.?\d*$/.test(event.target.value)) updatePlayer(player.key, { score: event.target.value }); }} className="h-12 w-20 text-right font-headline text-xl font-bold tabular-nums md:text-xl" />}
            {!draft.cooperative && <button type="button" aria-pressed={winners.has(player.key)} aria-label={`${player.name} won`} onClick={() => chooseWinner(player.key)} className={cn("flex h-12 w-12 items-center justify-center rounded-md border border-input text-muted-foreground transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", winners.has(player.key) && "border-gold bg-gold text-gold-foreground")}><Crown aria-hidden className={cn("h-6 w-6", winners.has(player.key) && "fill-current")} /></button>}
            <button type="button" aria-label={`Remove ${player.name}`} onClick={() => update({ players: draft.players.filter((entry) => entry.key !== player.key) })} className="flex h-11 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          {showDetails && <div className="mt-2 grid grid-cols-2 gap-2 pb-1 sm:grid-cols-4">{([["placement", "Place"], ["team", "Team"], ["role", "Role"], ["faction", "Faction"]] as const).map(([name, label]) => <div key={name}><Label htmlFor={`${player.key}-${name}`} className="text-xs text-muted-foreground">{label}</Label><Input id={`${player.key}-${name}`} inputMode={name === "placement" ? "numeric" : undefined} maxLength={name === "placement" ? 3 : name === "team" ? 40 : 80} value={player[name]} onChange={(event) => updatePlayer(player.key, { [name]: name === "placement" ? event.target.value.replace(/\D/g, "") : event.target.value })} /></div>)}</div>}
        </li>)}</ul>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          {!draft.cooperative && <div className="flex min-h-11 items-center gap-2"><Switch id="lowest-wins" checked={draft.lowestWins} onCheckedChange={(lowestWins) => update({ lowestWins, winnersChosen: false, rounds: draft.rounds.map((round) => ({ ...round, winners: undefined })) })} /><Label htmlFor="lowest-wins">Lowest score wins</Label></div>}
          <div className="flex min-h-11 items-center gap-2"><Switch id="player-details" checked={showDetails} onCheckedChange={setShowDetails} /><Label htmlFor="player-details">Places, teams and roles</Label></div>
          <Button type="button" variant="outline" size="sm" onClick={addRound}><Plus />Score by round</Button>
        </div>
        {draft.rounds.length > 0 && <div className="mt-4 overflow-x-auto rounded-xl bg-card p-4"><table className="w-full min-w-max border-separate border-spacing-2 text-left">
          <thead><tr><th className="pr-3 text-sm font-medium text-muted-foreground">Round</th>{draft.players.map((player) => <th key={player.key} className="max-w-24 truncate text-sm font-medium">{player.name}</th>)}{draft.cooperative && <th className="text-sm font-medium">Result</th>}<th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{draft.rounds.map((round, index) => <tr key={round.key}>
            <td><Input aria-label={`Name of round ${index + 1}`} maxLength={80} value={round.label} onChange={(event) => updateRound(round.key, { label: event.target.value })} className="h-11 w-28" /></td>
            {draft.players.map((player) => <td key={player.key}><Input aria-label={`${player.name}, ${round.label}`} inputMode="numeric" value={round.scores[player.key] ?? ""} onChange={(event) => { if (/^-?\d*\.?\d*$/.test(event.target.value)) update({ keepTotals: false, rounds: draft.rounds.map((entry) => entry.key === round.key ? { ...entry, winners: undefined, scores: { ...entry.scores, [player.key]: event.target.value } } : entry) }); }} className="h-11 w-20 text-right tabular-nums" /></td>)}
            {draft.cooperative && <td><select aria-label={`Result of ${round.label}`} className={fieldSelect} value={round.outcome} onChange={(event) => updateRound(round.key, { outcome: event.target.value as Outcome | "" })}><option value="">Choose</option><option value="win">Won</option><option value="loss">Lost</option><option value="draw">Draw</option></select></td>}
            <td><button type="button" aria-label={`Remove ${round.label}`} onClick={() => update({ keepTotals: false, rounds: draft.rounds.filter((entry) => entry.key !== round.key) })} className="flex h-11 w-8 items-center justify-center text-muted-foreground hover:text-destructive"><X aria-hidden className="h-5 w-5" /></button></td>
          </tr>)}</tbody>
        </table></div>}
      </Step>}
    </div>

    <div className="space-y-5 lg:sticky lg:top-9 lg:self-start">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
        <div className="space-y-1.5"><Label htmlFor="play-time">Minutes played</Label><Input id="play-time" inputMode="numeric" value={draft.playTime} onChange={(event) => update({ playTime: event.target.value.replace(/\D/g, "") })} className="h-11 bg-card" /></div>
        <div className="space-y-1.5"><Label htmlFor="played-at">When</Label><Input id="played-at" type="datetime-local" value={draft.playedAt} onChange={(event) => update({ playedAt: event.target.value })} className="h-11 bg-card" />{!editing && <p className="text-xs text-muted-foreground">Leave blank for right now.</p>}</div>
      </div>
      {eligibleTournaments.length > 0 && !draft.cooperative && <div className="space-y-1.5"><Label htmlFor="tournament">Part of a tournament?</Label><select id="tournament" className={fieldSelect} value={draft.tournamentId} onChange={(event) => update({ tournamentId: event.target.value })}><option value="">No</option>{eligibleTournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}</select></div>}
      <div className="space-y-1.5"><Label htmlFor="notes">Notes</Label><Textarea id="notes" maxLength={4000} rows={3} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} className="bg-card" /></div>
      {editing && <div className="space-y-1.5"><Label htmlFor="reason">What are you correcting?</Label><Input id="reason" maxLength={500} placeholder="Sam's score was wrong" value={reason} onChange={(event) => { setError(""); setReason(event.target.value); }} className="h-11 bg-card" /></div>}
      {error && <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive outline-none">{error}</p>}
      <Button type="submit" disabled={saving} className="h-12 w-full text-base">{saving ? "Saving…" : editing ? "Save correction" : "Save play"}</Button>
      {editing ? <ConfirmButton type="button" variant="ghost" className="w-full text-destructive" disabled={saving} title="Remove this play?" description="It stops counting toward wins and averages, and leaves the history." action="Remove play" onConfirm={remove}>Remove play</ConfirmButton>
        : <Button type="button" variant="ghost" className="w-full" disabled={saving} onClick={() => { setError(""); setDraft(emptyDraft()); }}>Start over</Button>}
    </div>
  </form>;
}
