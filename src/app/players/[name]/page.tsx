import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { PlayRow } from "@/components/play/play-row";
import { winRate } from "@/lib/calculations/plays";
import { getPlayers } from "@/services/player-service";
import { getStatisticsData } from "@/services/statistics-service";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({ params }: { params: Promise<{ name: string }> }) {
  const playerId = decodeURIComponent((await params).name);
  const [{ games, sessions: allSessions }, players] = await Promise.all([getStatisticsData(), getPlayers()]);
  const player = players.find((candidate) => candidate.id === playerId);
  const sessions = allSessions.filter((session) => session.players.some((entry) => entry.playerId === playerId));
  if (!player && !sessions.length) notFound();

  const won = (session: (typeof sessions)[number]) => session.players.some((entry) => entry.playerId === playerId && entry.isWinner);
  const name = player?.displayName ?? sessions[0]!.players.find((entry) => entry.playerId === playerId)!.name;
  const wins = sessions.filter(won).length;
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const opponents = new Map<string, { name: string; count: number }>();
  const byGame = new Map<string, { id: string; name: string; plays: number; wins: number }>();
  for (const session of sessions) {
    for (const entry of session.players) {
      if (entry.playerId !== playerId) opponents.set(entry.playerId, { name: entry.name, count: (opponents.get(entry.playerId)?.count ?? 0) + 1 });
    }
    const row = byGame.get(session.gameId) ?? { id: session.gameId, name: gamesById.get(session.gameId)?.name ?? session.gameNameSnapshot, plays: 0, wins: 0 };
    row.plays += 1;
    if (won(session)) row.wins += 1;
    byGame.set(session.gameId, row);
  }
  const opponent = [...opponents.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  const record = [...byGame.values()].sort((a, b) => b.wins - a.wins || b.plays - a.plays || a.name.localeCompare(b.name));

  return (
    <main className="space-y-12 px-4 py-6 md:px-8 md:py-9">
      <div>
        <Link href="/players" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Players</Link>
        <div className="mt-3 flex items-center gap-5">
          <Meeple id={playerId} className="h-20 w-20 md:h-28 md:w-28" />
          <div className="min-w-0"><h1 className="break-words text-4xl font-extrabold tracking-[-0.03em] md:text-5xl">{name}</h1>{player?.nickname && <p className="text-lg text-muted-foreground">Also called {player.nickname}</p>}
            <p className="mt-2 text-lg">{sessions.length ? <>Won <strong>{wins}</strong> of <strong>{sessions.length}</strong> plays, a {winRate(wins, sessions.length)}% win rate.{opponent && <> Most often up against <strong>{opponent.name}</strong>, {opponent.count} {opponent.count === 1 ? "time" : "times"}.</>}</> : "No plays logged yet."}</p>
          </div>
        </div>
      </div>
      {sessions.length > 0 && <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="by-game"><h2 id="by-game" className="text-xl font-bold">Best games</h2>
          <ul className="mt-2 divide-y">{record.map((row) => <li key={row.id} className="flex items-center gap-4 py-3">
            <GameBox game={gamesById.get(row.id) ?? { name: row.name, boxColor: "" }} className="w-11 rounded-[3px]" />
            <div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-3">{gamesById.has(row.id) ? <Link href={`/games/${row.id}`} className="truncate font-medium hover:underline">{row.name}</Link> : <span className="truncate font-medium">{row.name}</span>}<span className="whitespace-nowrap text-sm text-muted-foreground"><strong className="font-headline text-base text-foreground">{row.wins}</strong> of {row.plays}</span></div>
              <div aria-hidden className="mt-1.5 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-chart-1" style={{ width: `${winRate(row.wins, row.plays)}%` }} /></div></div>
          </li>)}</ul>
        </section>
        <section aria-labelledby="recent"><h2 id="recent" className="text-xl font-bold">Recent plays</h2>
          <ul className="mt-1 divide-y">{sessions.slice(0, 12).map((session) => <PlayRow key={session.id} session={session} game={gamesById.get(session.gameId)} href={`/games/${session.gameId}`} />)}</ul>
        </section>
      </div>}
    </main>
  );
}
