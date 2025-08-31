
import { Header } from '@/components/layout/header';
import { getGames, Game } from '@/services/game-service';
import { getPlaySessions, PlaySession } from '@/services/play-session-service';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { StatCard } from '@/components/dashboard/stat-card';
import { Gamepad2, Swords, Trophy, Percent, Crown, Shield } from 'lucide-react';
import Link from 'next/link';

export const revalidate = 0;

interface PlayerProfilePageProps {
  params: {
    name: string;
  };
}

interface GameStats {
    name: string;
    gameId: string;
    plays: number;
    wins: number;
}

interface PlayerProfile {
    name: string;
    totalPlays: number;
    totalWins: number;
    winRate: number;
    nemesis: { name: string; encounters: number };
    gameStats: GameStats[];
}

async function getPlayerProfile(playerName: string): Promise<PlayerProfile | null> {
    const [sessions, games] = await Promise.all([getPlaySessions(), getGames()]);

    const decodedPlayerName = decodeURIComponent(playerName);
    
    const playerSessions = sessions.filter(s => s.players.some(p => p.name === decodedPlayerName));

    if (playerSessions.length === 0) {
        return null;
    }

    const totalPlays = playerSessions.length;
    const totalWins = playerSessions.filter(s => s.players.some(p => p.name === decodedPlayerName && p.isWinner)).length;
    const winRate = totalPlays > 0 ? Math.round((totalWins / totalPlays) * 100) : 0;

    const opponentCounts: Record<string, number> = {};
    playerSessions.forEach(session => {
        session.players.forEach(player => {
            if (player.name !== decodedPlayerName) {
                opponentCounts[player.name] = (opponentCounts[player.name] || 0) + 1;
            }
        });
    });

    const nemesisName = Object.keys(opponentCounts).reduce((a, b) => opponentCounts[a] > opponentCounts[b] ? a : b, '');
    const nemesis = {
        name: nemesisName || 'N/A',
        encounters: opponentCounts[nemesisName] || 0,
    };

    const gameStatsMap: Record<string, { plays: number, wins: number }> = {};
    const gamesMap = new Map(games.map(g => [g.id, g.name]));

    playerSessions.forEach(session => {
        const gameName = gamesMap.get(session.gameId) || 'Unknown Game';
        if (!gameStatsMap[gameName]) {
            gameStatsMap[gameName] = { plays: 0, wins: 0 };
        }
        gameStatsMap[gameName].plays += 1;
        if (session.players.find(p => p.name === decodedPlayerName && p.isWinner)) {
            gameStatsMap[gameName].wins += 1;
        }
    });

    const gameStats = Object.entries(gameStatsMap).map(([name, stats]) => {
         const game = games.find(g => g.name === name);
         return {
            name,
            gameId: game ? game.id : '',
            plays: stats.plays,
            wins: stats.wins,
        };
    }).sort((a,b) => b.plays - a.plays);

    return { name: decodedPlayerName, totalPlays, totalWins, winRate, nemesis, gameStats };
}


export default async function PlayerProfilePage({ params }: PlayerProfilePageProps) {
  const profile = await getPlayerProfile(params.name);

  if (!profile) {
    return (
      <div className="flex min-h-screen w-full flex-col">
        <Header title="Player Not Found" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <h2 className="text-2xl font-bold">Oops!</h2>
            <p className="text-muted-foreground">We couldn't find stats for that player.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title={profile.name} />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Wins" value={profile.totalWins.toString()} icon={Trophy} />
            <StatCard title="Total Plays" value={profile.totalPlays.toString()} icon={Gamepad2} />
            <StatCard title="Win Rate" value={`${profile.winRate}%`} icon={Percent} />
            <StatCard title="Nemesis" value={profile.nemesis.name} icon={Swords} description={`${profile.nemesis.encounters} encounters`} />
        </div>

        <Card>
            <CardHeader>
                <CardTitle>Game Performance</CardTitle>
                <CardDescription>A breakdown of this player's performance in each game.</CardDescription>
            </CardHeader>
            <CardContent>
                 <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Game</TableHead>
                            <TableHead className="text-center">Plays</TableHead>
                            <TableHead className="text-center">Wins</TableHead>
                            <TableHead className="text-right">Win Rate</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {profile.gameStats.map(stat => (
                            <TableRow key={stat.name}>
                                <TableCell className="font-medium">
                                    <Link href={`/games/${stat.gameId}`} className="hover:underline">
                                        {stat.name}
                                    </Link>
                                </TableCell>
                                <TableCell className="text-center">{stat.plays}</TableCell>
                                <TableCell className="text-center">{stat.wins}</TableCell>
                                <TableCell className="text-right">{stat.plays > 0 ? Math.round((stat.wins / stat.plays) * 100) : 0}%</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                 </Table>
            </CardContent>
        </Card>
      </main>
    </div>
  );
}
