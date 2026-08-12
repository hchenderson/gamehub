import Link from "next/link";
import { Gamepad2, Percent, Trophy } from "lucide-react";
import { Header } from "@/components/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlayers } from "@/services/player-service";
import { getPlaySessions } from "@/services/play-session-service";
import { PlayerIdentityManager } from "@/components/players/player-identity-manager";
import { requireHousehold } from "@/server/auth";

export const dynamic = "force-dynamic";

interface PlayerStats {
  id: string;
  name: string;
  totalPlays: number;
  totalWins: number;
  winRate: number;
}

async function getPlayerStats(): Promise<PlayerStats[]> {
  const [players, sessions] = await Promise.all([getPlayers(), getPlaySessions()]);
  const stats = new Map(players.map((player) => [player.id, {
    id: player.id,
    name: player.displayName,
    totalPlays: 0,
    totalWins: 0,
    winRate: 0,
  }]));

  sessions.forEach((session) => session.players.forEach((player) => {
    const current = stats.get(player.playerId) ?? {
      id: player.playerId,
      name: player.name,
      totalPlays: 0,
      totalWins: 0,
      winRate: 0,
    };
    current.totalPlays += 1;
    if (player.isWinner) current.totalWins += 1;
    current.winRate = Math.round((current.totalWins / current.totalPlays) * 100);
    stats.set(player.playerId, current);
  }));

  return [...stats.values()].sort((a, b) => b.totalWins - a.totalWins || b.totalPlays - a.totalPlays || a.name.localeCompare(b.name));
}

export default async function PlayersPage() {
  const [players, householdPlayers, context] = await Promise.all([getPlayerStats(), getPlayers(), requireHousehold()]);
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Player Stats" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <PlayerIdentityManager players={householdPlayers} canManage={context.role === "owner" || context.role === "admin"} />
        {players.length ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {players.map((player) => (
              <Link href={`/players/${encodeURIComponent(player.id)}`} key={player.id} className="block rounded-lg transition-shadow hover:shadow-lg">
                <Card className="h-full">
                  <CardHeader><CardTitle className="text-xl">{player.name}</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm"><Trophy className="h-4 w-4 text-muted-foreground" />Total Wins</span><strong>{player.totalWins}</strong></div>
                    <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm"><Gamepad2 className="h-4 w-4 text-muted-foreground" />Total Plays</span><strong>{player.totalPlays}</strong></div>
                    <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm"><Percent className="h-4 w-4 text-muted-foreground" />Win Rate</span><strong>{player.winRate}%</strong></div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed p-10 text-center">
            <div><h3 className="text-2xl font-bold">No Player Data</h3><p className="text-sm text-muted-foreground">Log a play session to create household player records.</p></div>
          </div>
        )}
      </main>
    </div>
  );
}
