"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { reportTournamentMatchAction, resetTournamentMatchAction, type TournamentMatch } from "@/services/tournament-service";

export function MatchBoard({ tournamentId, matches, playerNames, active, canManage }: { tournamentId: string; matches: TournamentMatch[]; playerNames: Record<string, string>; active: boolean; canManage: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [error, setError] = useState("");
  if (!matches.length) return null;
  const submit = (match: TournamentMatch) => startTransition(async () => {
    setError("");
    try {
      const values = scores[match.id] ?? Object.fromEntries(match.playerIds.map((id) => [id, match.scores[id] ?? 0]));
      const ranked = [...match.playerIds].sort((a, b) => (values[b] ?? 0) - (values[a] ?? 0));
      const winnerId = ranked.length > 1 && values[ranked[0]!] === values[ranked[1]!] ? null : ranked[0] ?? null;
      await reportTournamentMatchAction(tournamentId, { matchId: match.id, scores: values, winnerId });
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The result could not be saved."); }
  });
  const reopen = (match: TournamentMatch) => {
    if (!window.confirm("Reopen this result? Any later elimination-round results that depend on it will also be cleared.")) return;
    startTransition(async () => {
      setError("");
      try { await resetTournamentMatchAction(tournamentId, match.id); router.refresh(); }
      catch (caught) { setError(caught instanceof Error ? caught.message : "The result could not be reopened."); }
    });
  };
  return <Card><CardHeader><CardTitle>Match board</CardTitle><CardDescription>Record match scores. Administrators can reopen a result before correcting it; dependent elimination rounds are cleared safely.</CardDescription></CardHeader><CardContent className="grid gap-4 lg:grid-cols-2">{matches.map((match) => <div key={match.id} className="space-y-3 rounded-lg border p-3"><div className="flex justify-between gap-2"><strong>{match.label}</strong><span className="text-sm capitalize text-muted-foreground">{match.status}</span></div>{match.playerIds.length ? match.playerIds.map((playerId) => <div key={playerId} className="grid grid-cols-[1fr_7rem] items-center gap-2"><span>{playerNames[playerId] ?? "Player"}{match.winnerId === playerId ? " · Winner" : ""}</span><Input aria-label={`${playerNames[playerId] ?? "Player"} score`} type="number" disabled={!active || match.status !== "pending" || pending || match.playerIds.length < 2} value={scores[match.id]?.[playerId] ?? match.scores[playerId] ?? 0} onChange={(event) => setScores((current) => ({ ...current, [match.id]: { ...(current[match.id] ?? match.scores), [playerId]: Number(event.target.value) } }))} /></div>) : <p className="text-sm text-muted-foreground">Waiting for prior matches.</p>}<div className="flex gap-2">{active && match.status === "pending" && match.playerIds.length > 1 && <Button size="sm" disabled={pending} onClick={() => submit(match)}>Report result</Button>}{active && canManage && match.status === "completed" && match.playerIds.length > 1 && <Button size="sm" variant="outline" disabled={pending} onClick={() => reopen(match)}>Reopen result</Button>}</div></div>)}{error && <p role="alert" className="text-sm text-destructive lg:col-span-2">{error}</p>}</CardContent></Card>;
}
