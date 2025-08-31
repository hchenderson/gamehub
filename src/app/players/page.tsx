
import { Header } from '@/components/layout/header';
import { getGames, Game } from '@/services/game-service';
import { getPlaySessions, PlaySession } from '@/services/play-session-service';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Trophy, Gamepad2, Percent } from 'lucide-react';
import Link from 'next/link';

export const revalidate = 0;

interface PlayerStats {
  name: string;
  totalPlays: number;
  totalWins: number;
  winRate: number;
}

async function getPlayerStats(): Promise<PlayerStats[]> {
  const [games, sessions] = await Promise.all([getGames(), getPlaySessions()]);

  const playerMap = new Map<string, { totalPlays: number; totalWins: number }>();

  sessions.forEach(session => {
    session.players.forEach(player => {
      if (!player.name) return;

      const stats = playerMap.get(player.name) || { totalPlays: 0, totalWins: 0 };
      
      stats.totalPlays += 1;
      if (player.isWinner) {
        stats.totalWins += 1;
      }
      
      playerMap.set(player.name, stats);
    });
  });

  const playerStats = Array.from(playerMap.entries()).map(([name, data]) => ({
    name,
    totalPlays: data.totalPlays,
    totalWins: data.totalWins,
    winRate: data.totalPlays > 0 ? Math.round((data.totalWins / data.totalPlays) * 100) : 0,
  }));

  // Sort players by total wins
  return playerStats.sort((a, b) => b.totalWins - a.totalWins);
}

export default async function PlayersPage() {
  const playerStats = await getPlayerStats();

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Player Stats" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        {playerStats.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {playerStats.map((player) => (
              <Link href={`/players/${encodeURIComponent(player.name)}`} key={player.name} className="block hover:shadow-lg transition-shadow duration-200 rounded-lg">
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="text-xl">{player.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm">
                        <Trophy className="h-4 w-4 text-muted-foreground" />
                        <span>Total Wins</span>
                      </div>
                      <span className="font-bold">{player.totalWins}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm">
                        <Gamepad2 className="h-4 w-4 text-muted-foreground" />
                        <span>Total Plays</span>
                      </div>
                      <span className="font-bold">{player.totalPlays}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm">
                        <Percent className="h-4 w-4 text-muted-foreground" />
                        <span>Win Rate</span>
                      </div>
                      <span className="font-bold">{player.winRate}%</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
            <div className="flex flex-col items-center gap-1 text-center">
              <h3 className="text-2xl font-bold tracking-tight">
                No Player Data
              </h3>
              <p className="text-sm text-muted-foreground">
                Log a few play sessions to see player stats here.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
