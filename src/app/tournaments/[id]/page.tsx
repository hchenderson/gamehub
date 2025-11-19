
import { Header } from '@/components/header';
import { getTournamentById, Tournament } from '@/services/tournament-service';
import { getPlaySessions, getPlaySessionsByTournamentId, PlaySession } from '@/services/play-session-service';
import { getGames, Game } from '@/services/game-service';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from '@/components/ui/badge';
import { Trophy, Gamepad2, Percent, Users, Calendar, Crown } from 'lucide-react';
import { format } from 'date-fns';
import { CompleteTournamentDialog } from '@/components/tournaments/complete-tournament-dialog';
import { Timestamp } from 'firebase/firestore';
import { EditTournamentDialog } from '@/components/tournaments/edit-tournament-dialog';

export const revalidate = 0;

interface TournamentDetailsPageProps {
  params: {
    id: string;
  };
}

interface PlayerStats {
  name: string;
  plays: number;
  wins: number;
  winRate: number;
}

async function getPlayers() {
    const sessions = await getPlaySessions();
    const playerSet = new Set<string>();
    sessions.forEach(session => {
        session.players.forEach(player => {
            if (player.name) {
                playerSet.add(player.name);
            }
        });
    });
    return Array.from(playerSet).sort();
}

function calculateLeaderboard(sessions: PlaySession[], playerNames: string[]): PlayerStats[] {
  const stats: Record<string, { plays: number; wins: number }> = {};

  playerNames.forEach(name => {
    stats[name] = { plays: 0, wins: 0 };
  });

  sessions.forEach(session => {
    session.players.forEach(player => {
      if (stats[player.name]) {
        stats[player.name].plays += 1;
        if (player.isWinner) {
          stats[player.name].wins += 1;
        }
      }
    });
  });

  return Object.entries(stats).map(([name, data]) => ({
    name,
    plays: data.plays,
    wins: data.wins,
    winRate: data.plays > 0 ? Math.round((data.wins / data.plays) * 100) : 0,
  })).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
}


export default async function TournamentDetailsPage({ params }: TournamentDetailsPageProps) {
  const tournament = await getTournamentById(params.id);

  if (!tournament) {
    return (
      <div className="flex min-h-screen w-full flex-col">
        <Header title="Tournament Not Found" />
        <main className="flex flex-1 items-center justify-center">
          <p>The tournament you are looking for could not be found.</p>
        </main>
      </div>
    );
  }

  const [sessions, games, allPlayers] = await Promise.all([
      getPlaySessionsByTournamentId(tournament.id),
      getGames(),
      getPlayers()
  ]);

  const gamesMap = new Map(games.map(g => [g.id, g.name]));
  const leaderboard = calculateLeaderboard(sessions, tournament.playerNames);
  const winner = leaderboard.length > 0 ? leaderboard[0] : null;

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title={tournament.name}>
        {tournament.status === 'Active' && (
          <div className="ml-auto flex items-center gap-2">
            <EditTournamentDialog tournament={tournament} allGames={games} allPlayers={allPlayers} />
            <CompleteTournamentDialog tournamentId={tournament.id} />
          </div>
        )}
      </Header>
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <Card>
            <CardHeader>
                <div className="flex items-start justify-between">
                    <CardTitle className="text-2xl">{tournament.name}</CardTitle>
                    <Badge variant={tournament.status === 'Active' ? 'default' : 'secondary'}>
                        {tournament.status}
                    </Badge>
                </div>
                <CardDescription>
                    Games: {tournament.gameIds.map(id => gamesMap.get(id) || 'Unknown').join(', ')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <h4 className="text-sm font-medium mb-2">Players</h4>
                        <div className="flex flex-wrap gap-2">
                            {tournament.playerNames.map(name => (
                                <Badge key={name} variant="outline">{name}</Badge>
                            ))}
                        </div>
                    </div>
                     {tournament.status === 'Completed' && winner && (
                        <div className="bg-yellow-100/50 dark:bg-yellow-900/20 p-4 rounded-lg text-center">
                            <h4 className="text-lg font-bold text-yellow-600 dark:text-yellow-400 flex items-center justify-center gap-2">
                                <Crown className="h-6 w-6" />
                                Tournament Champion
                            </h4>
                            <p className="text-2xl font-headline mt-1">{winner.name}</p>
                            <p className="text-sm text-muted-foreground">{winner.wins} Wins, {winner.winRate}% Win Rate</p>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>Leaderboard</CardTitle>
                    <CardDescription>Current player standings for this tournament.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Player</TableHead>
                                <TableHead className="text-center"><Trophy className="inline-block h-4 w-4" /></TableHead>
                                <TableHead className="text-center"><Gamepad2 className="inline-block h-4 w-4" /></TableHead>
                                <TableHead className="text-right"><Percent className="inline-block h-4 w-4" /></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {leaderboard.map((player, index) => (
                                <TableRow key={player.name} className={tournament.status === 'Completed' && index === 0 ? 'bg-green-100/50 dark:bg-green-900/20' : ''}>
                                    <TableCell className="font-medium">{player.name}</TableCell>
                                    <TableCell className="text-center">{player.wins}</TableCell>
                                    <TableCell className="text-center">{player.plays}</TableCell>
                                    <TableCell className="text-right">{player.winRate}%</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Recent Plays</CardTitle>
                    <CardDescription>Play sessions logged for this tournament.</CardDescription>
                </CardHeader>
                <CardContent>
                    {sessions.length > 0 ? (
                        <div className="space-y-4">
                            {sessions.map(session => {
                                const winner = session.players.find(p => p.isWinner);
                                const playedAtDate = session.playedAt instanceof Timestamp ? session.playedAt.toDate() : new Date(session.playedAt);
                                return (
                                    <div key={session.id} className="flex items-center gap-4 rounded-lg border p-3">
                                        <div className="flex-1">
                                            <p className="font-semibold">{gamesMap.get(session.gameId) || 'Unknown Game'}</p>
                                            <p className="text-sm text-muted-foreground">Winner: {winner?.name || 'N/A'}</p>
                                        </div>
                                        <div className="text-sm text-muted-foreground">
                                            {format(playedAtDate, 'PPP')}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="text-center text-muted-foreground py-8">No plays logged for this tournament yet.</p>
                    )}
                </CardContent>
            </Card>
        </div>
      </main>
    </div>
  );
}
