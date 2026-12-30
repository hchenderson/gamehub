"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { matchesByRound } from "@/lib/calculations/tournaments";
import { cn } from "@/lib/utils";
import { reportTournamentMatchAction, resetTournamentMatchAction, type TournamentMatch } from "@/services/tournament-service";

interface MatchBoardProps { tournamentId: string; matches: TournamentMatch[]; playerNames: Record<string, string>; active: boolean; canManage: boolean; knockout: boolean }

export function MatchBoard({ tournamentId, matches, playerNames, active, canManage, knockout }: MatchBoardProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [scores, setScores] = useState<Record<string, Record<string, string>>>({});
  const [reopening, setReopening] = useState<TournamentMatch | null>(null);
  const [error, setError] = useState<{ matchId: string; text: string } | null>(null);
  if (!matches.length) return null;

  const run = (matchId: string, operation: () => Promise<unknown>) => startTransition(async () => {
    setError(null);
    try { await operation(); setScores((current) => ({ ...current, [matchId]: {} })); router.refresh(); }
    catch (caught) { setError({ matchId, text: caught instanceof Error ? caught.message : "The result wasn't saved. Try again." }); }
  });
  const submit = (match: TournamentMatch) => {
    const typed = scores[match.id] ?? {};
    if (match.playerIds.some((id) => !typed[id]?.trim())) { setError({ matchId: match.id, text: "Enter a score for both players." }); return; }
    const values = Object.fromEntries(match.playerIds.map((id) => [id, Number(typed[id])]));
    const best = Math.max(...Object.values(values));
    const leaders = match.playerIds.filter((id) => values[id] === best);
    run(match.id, () => reportTournamentMatchAction(tournamentId, { matchId: match.id, scores: values, winnerId: leaders.length === 1 ? leaders[0]! : null }));
  };

  const card = (match: TournamentMatch) => {
    const open = active && match.status === "pending" && match.playerIds.length > 1;
    const bye = match.status === "completed" && match.playerIds.length < 2;
    return <li key={match.id} className={cn("rounded-lg bg-card p-3", match.status === "waiting" && "bg-transparent shadow-[inset_0_0_0_1px_hsl(var(--border))]")}>
      <form onSubmit={(event) => { event.preventDefault(); submit(match); }}>
        <p className="mb-1 text-sm text-muted-foreground">{knockout ? match.label.split(" · ").at(-1) : match.label}</p>
        {match.playerIds.map((id) => <div key={id} className="flex min-h-11 items-center gap-2.5">
          <Meeple id={id} className="h-6 w-6" /><span className={cn("min-w-0 flex-1 truncate", match.winnerId === id && "font-semibold")}>{playerNames[id] ?? "Player"}</span>
          {match.winnerId === id && !bye && <Crown aria-label="Winner" className="h-4 w-4 fill-gold text-gold" />}
          {open ? <Input aria-label={`${playerNames[id] ?? "Player"}'s score, ${match.label}`} inputMode="numeric" placeholder="0" disabled={pending} value={scores[match.id]?.[id] ?? ""} onChange={(event) => { if (/^-?\d*\.?\d*$/.test(event.target.value)) setScores((current) => ({ ...current, [match.id]: { ...current[match.id], [id]: event.target.value } })); }} className="w-16 text-right font-headline text-lg font-bold tabular-nums md:text-lg" />
            : !bye && match.status === "completed" && <span className="font-headline text-lg font-bold tabular-nums">{match.scores[id] ?? 0}</span>}
        </div>)}
        {match.status === "waiting" && <p className="min-h-11 content-center text-sm text-muted-foreground">Waiting for earlier results</p>}
        {bye && <p className="text-sm text-muted-foreground">Straight through to the next round</p>}
        {match.status === "completed" && !bye && !match.winnerId && <p className="text-sm text-muted-foreground">Draw</p>}
        {error?.matchId === match.id && <p role="alert" className="mt-1 text-sm font-medium text-destructive">{error.text}</p>}
        {open && <Button type="submit" className="mt-2 w-full" variant="secondary" disabled={pending}>Save result</Button>}
        {active && canManage && match.status === "completed" && !bye && <Button type="button" variant="ghost" size="sm" className="mt-1 w-full" disabled={pending} onClick={() => setReopening(match)}>Correct this result</Button>}
      </form>
    </li>;
  };
  const rounds = matchesByRound(matches);

  return <section aria-labelledby="matches"><h2 id="matches" className="mb-3 text-xl font-bold">{knockout ? "Bracket" : "Matches"}</h2>
    {knockout ? <div className="overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="Bracket"><ol className="flex min-w-max gap-5">{rounds.map(({ round, matches: entries }) => {
      const left = rounds.length - round;
      return <li key={round} className="flex w-60 flex-col"><h3 className="mb-2 font-semibold">{left === 0 ? "Final" : left === 1 ? "Semifinals" : left === 2 ? "Quarterfinals" : `Round ${round}`}</h3><ul className="flex flex-1 flex-col justify-around gap-3">{entries.map(card)}</ul></li>;
    })}</ol></div> : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{matches.map(card)}</ul>}
    <AlertDialog open={reopening !== null} onOpenChange={(next) => { if (!next) setReopening(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Correct this result?</AlertDialogTitle><AlertDialogDescription>{knockout ? "The score is cleared so you can enter it again. Later rounds that depend on it are cleared too." : "The score is cleared so you can enter it again."}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction onClick={() => { if (reopening) run(reopening.id, () => resetTournamentMatchAction(tournamentId, reopening.id)); }}>Clear the score</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
