import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Crown } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { PlayRow } from "@/components/play/play-row";
import { CompleteTournamentDialog } from "@/components/tournaments/complete-tournament-dialog";
import { EditTournamentDialog } from "@/components/tournaments/edit-tournament-dialog";
import { MatchBoard } from "@/components/tournaments/match-board";
import { SaveTemplateButton } from "@/components/tournaments/save-template-button";
import { FORMAT_LABEL, championNames } from "@/components/tournaments/tournament-list";
import { Button } from "@/components/ui/button";
import { winRate } from "@/lib/calculations/plays";
import { matchStandings } from "@/lib/calculations/tournaments";
import { requireHousehold } from "@/server/auth";
import { getGames } from "@/services/game-service";
import { getPlaySessionsByTournamentId, type PlaySession } from "@/services/play-session-service";
import { getPlayers } from "@/services/player-service";
import { getTournamentById, type Tournament, type TournamentStanding } from "@/services/tournament-service";

export const revalidate = 0;

function playStandings(tournament: Tournament, sessions: PlaySession[]): TournamentStanding[] {
  return tournament.playerIds.map((playerId, index) => {
    const entries = sessions.flatMap((session) => session.players.filter((player) => player.playerId === playerId));
    const wins = entries.filter((entry) => entry.isWinner).length;
    return { playerId, name: tournament.playerNames[index] ?? "Player", plays: entries.length, wins, winRate: winRate(wins, entries.length) };
  }).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
}

export default async function TournamentDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [tournament, context] = await Promise.all([getTournamentById(id), requireHousehold()]);
  if (!tournament) notFound();
  const [sessions, games, allPlayers] = await Promise.all([getPlaySessionsByTournamentId(id), getGames(), getPlayers()]);
  const canManage = context.role === "owner" || context.role === "admin";
  const active = tournament.status === "Active";
  const hasMatches = tournament.matches.length > 0;
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const table = !active && tournament.finalStandings ? tournament.finalStandings : hasMatches ? matchStandings(tournament) : playStandings(tournament, sessions);
  const champions = championNames(tournament);

  return <main className="space-y-10 px-4 py-6 md:px-8 md:py-9">
    <div>
      <Link href="/tournaments" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Tournaments</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
        <div><h1 className="text-4xl font-extrabold tracking-[-0.03em] md:text-5xl">{tournament.name}</h1><p className="mt-2 text-lg text-muted-foreground">{FORMAT_LABEL[tournament.format]}, {tournament.playerIds.length} players</p></div>
        {active && <div className="flex flex-wrap items-start gap-2">{!hasMatches && <Button asChild><Link href="/log-play">Log a play</Link></Button>}<EditTournamentDialog tournament={tournament} allGames={games} allPlayers={allPlayers} /><SaveTemplateButton tournamentId={tournament.id} />{canManage && <CompleteTournamentDialog tournamentId={tournament.id} />}</div>}
      </div>
      <ul className="mt-5 flex flex-wrap gap-3">{tournament.gameIds.map((gameId) => { const game = gamesById.get(gameId); return <li key={gameId} className="w-16">{game ? <Link href={`/games/${gameId}`} aria-label={game.name}><GameBox game={game} /></Link> : <GameBox game={{ name: "Removed game", boxColor: "gray" }} />}</li>; })}</ul>
    </div>

    {champions.length > 0 && <section aria-label="Champion" className="flex items-center gap-5 rounded-xl bg-gold p-6 text-gold-foreground md:p-8"><Crown aria-hidden className="h-14 w-14 fill-current md:h-20 md:w-20" /><div><p className="font-medium">{champions.length > 1 ? "Champions" : "Champion"}</p><p className="font-headline text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">{champions.join(" and ")}</p></div></section>}

    <MatchBoard tournamentId={tournament.id} matches={tournament.matches} playerNames={Object.fromEntries(tournament.playerIds.map((playerId, index) => [playerId, tournament.playerNames[index] ?? "Player"]))} active={active} canManage={canManage} knockout={tournament.format === "single-elimination"} />

    <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-2">
      <section aria-labelledby="table"><h2 id="table" className="mb-3 text-xl font-bold">{active ? "Standings" : "Final standings"}</h2>
        <table className="w-full"><thead><tr className="border-b text-sm text-muted-foreground"><th className="py-2 text-left font-normal">Player</th><th className="w-14 text-right font-normal">Wins</th><th className="w-14 text-right font-normal">{hasMatches ? "Games" : "Plays"}</th><th className="w-16 text-right font-normal">{hasMatches ? "Points" : "Rate"}</th></tr></thead>
          <tbody className="divide-y">{table.map((row, index) => <tr key={row.playerId ?? `${row.name}-${index}`}><td className="py-2.5"><span className="flex items-center gap-2.5"><Meeple id={row.playerId ?? row.name} className="h-6 w-6" /><span className="font-medium">{row.name}</span></span></td><td className="text-right font-headline text-lg font-extrabold tabular-nums">{row.wins}</td><td className="text-right tabular-nums">{row.plays}</td><td className="text-right tabular-nums">{hasMatches && row.points !== undefined ? row.points : `${row.winRate}%`}</td></tr>)}</tbody></table>
      </section>
      <section aria-labelledby="tournament-plays"><h2 id="tournament-plays" className="text-xl font-bold">Logged plays</h2>
        {sessions.length ? <ul className="mt-1 divide-y">{sessions.map((session) => <PlayRow key={session.id} session={session} game={gamesById.get(session.gameId)} href={gamesById.has(session.gameId) ? `/games/${session.gameId}` : undefined} />)}</ul> : <p className="mt-2 text-muted-foreground">{hasMatches ? "Match results are kept in the board above." : "Choose this tournament when you log a play and it will count here."}</p>}
      </section>
    </div>
  </main>;
}
