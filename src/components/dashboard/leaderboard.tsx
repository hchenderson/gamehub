
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@/components/ui/tabs";
import { Game } from "@/services/game-service";
import { PlaySession } from "@/services/play-session-service";

interface LeaderboardProps {
    games: Game[];
    sessions: PlaySession[];
}

export function Leaderboard({ games, sessions }: LeaderboardProps) {

  const topGames = games.map(game => {
    const plays = sessions.filter(s => s.gameId === game.id).length;
    return { name: game.name, plays };
  }).sort((a, b) => b.plays - a.plays).slice(0, 5);


  const playerWins = sessions.reduce((acc, session) => {
    session.players.filter((player) => player.isWinner).forEach((player) => {
      const key = player.userId ?? `${session.householdName ?? "household"}:${player.playerId}`;
      const existing = acc.get(key) ?? { name: player.name, wins: 0 };
      existing.wins += 1;
      acc.set(key, existing);
    });
    return acc;
  }, new Map<string, { name: string; wins: number }>());

  const topPlayers = [...playerWins.values()]
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 5);


  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Leaderboards</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="top-games" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="top-games">Top Games</TabsTrigger>
            <TabsTrigger value="top-players">Top Players</TabsTrigger>
          </TabsList>
          <TabsContent value="top-games">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Game</TableHead>
                  <TableHead className="text-right">Plays</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topGames.map((game) => (
                    <TableRow key={game.name}>
                        <TableCell className="font-medium">{game.name}</TableCell>
                        <TableCell className="text-right">{game.plays}</TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="top-players">
             <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Player</TableHead>
                  <TableHead className="text-right">Wins</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topPlayers.map((player) => (
                    <TableRow key={player.name}>
                        <TableCell className="font-medium flex items-center gap-3">
                           
                            {player.name}
                        </TableCell>
                        <TableCell className="text-right">{player.wins}</TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
