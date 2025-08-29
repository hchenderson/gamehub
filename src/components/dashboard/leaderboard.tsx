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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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


  const playerWins = sessions.flatMap(s => s.players)
    .filter(p => p.isWinner)
    .reduce((acc, player) => {
        acc[player.name] = (acc[player.name] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

  const topPlayers = Object.entries(playerWins)
    .map(([name, wins]) => ({ name, wins, avatar: `https://picsum.photos/seed/${name}/40/40` }))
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
                           <Avatar className="h-8 w-8">
                                <AvatarImage src={player.avatar} alt={player.name} data-ai-hint="person portrait" />
                                <AvatarFallback>{player.name.charAt(0)}</AvatarFallback>
                            </Avatar>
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
