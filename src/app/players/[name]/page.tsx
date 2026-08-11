import Link from "next/link";
import { notFound } from "next/navigation";
import { Gamepad2, Percent, Swords, Trophy } from "lucide-react";
import { Header } from "@/components/header";
import { StatCard } from "@/components/dashboard/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getGames } from "@/services/game-service";
import { getPlayers } from "@/services/player-service";
import { getPlaySessions } from "@/services/play-session-service";

export const dynamic = "force-dynamic";

interface PlayerProfilePageProps { params: Promise<{ name: string }> }

export default async function PlayerProfilePage({ params }: PlayerProfilePageProps) {
  const playerId = decodeURIComponent((await params).name);
  const [sessions, games, players] = await Promise.all([getPlaySessions(), getGames(), getPlayers()]);
  const player = players.find((candidate) => candidate.id === playerId);
  const playerSessions = sessions.filter((session) => session.players.some((entry) => entry.playerId === playerId));
  if (!player && !playerSessions.length) notFound();

  const displayName = player?.displayName ?? playerSessions[0]!.players.find((entry) => entry.playerId === playerId)!.name;
  const totalPlays = playerSessions.length;
  const totalWins = playerSessions.filter((session) => session.players.some((entry) => entry.playerId === playerId && entry.isWinner)).length;
  const opponentCounts = new Map<string, { name: string; encounters: number }>();
  playerSessions.forEach((session) => session.players.forEach((entry) => {
    if (entry.playerId === playerId) return;
    const opponent = opponentCounts.get(entry.playerId) ?? { name: entry.name, encounters: 0 };
    opponent.encounters += 1;
    opponentCounts.set(entry.playerId, opponent);
  }));
  const nemesis = [...opponentCounts.values()].sort((a, b) => b.encounters - a.encounters)[0] ?? { name: "N/A", encounters: 0 };
  const gamesMap = new Map(games.map((game) => [game.id, game.name]));
  const gameStats = new Map<string, { gameId: string; name: string; plays: number; wins: number }>();
  playerSessions.forEach((session) => {
    const current = gameStats.get(session.gameId) ?? { gameId: session.gameId, name: gamesMap.get(session.gameId) ?? session.gameNameSnapshot, plays: 0, wins: 0 };
    current.plays += 1;
    if (session.players.some((entry) => entry.playerId === playerId && entry.isWinner)) current.wins += 1;
    gameStats.set(session.gameId, current);
  });

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title={displayName} />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Total Wins" value={String(totalWins)} icon={Trophy} />
          <StatCard title="Total Plays" value={String(totalPlays)} icon={Gamepad2} />
          <StatCard title="Win Rate" value={`${totalPlays ? Math.round((totalWins / totalPlays) * 100) : 0}%`} icon={Percent} />
          <StatCard title="Nemesis" value={nemesis.name} icon={Swords} description={`${nemesis.encounters} encounters`} />
        </div>
        <Card>
          <CardHeader><CardTitle>Game Performance</CardTitle><CardDescription>Performance recorded inside this household only.</CardDescription></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Game</TableHead><TableHead className="text-center">Plays</TableHead><TableHead className="text-center">Wins</TableHead><TableHead className="text-right">Win Rate</TableHead></TableRow></TableHeader>
              <TableBody>{[...gameStats.values()].sort((a, b) => b.plays - a.plays).map((stat) => (
                <TableRow key={stat.gameId}>
                  <TableCell className="font-medium"><Link href={`/games/${stat.gameId}`} className="hover:underline">{stat.name}</Link></TableCell>
                  <TableCell className="text-center">{stat.plays}</TableCell><TableCell className="text-center">{stat.wins}</TableCell><TableCell className="text-right">{Math.round((stat.wins / stat.plays) * 100)}%</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
