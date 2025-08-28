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

const topGames = [
    { name: "Catan", plays: 102 },
    { name: "Ticket to Ride", plays: 85 },
    { name: "Wingspan", plays: 73 },
    { name: "Scythe", plays: 61 },
    { name: "Gloomhaven", plays: 45 },
];

const topPlayers = [
    { name: "Alice", wins: 154, avatar: "https://picsum.photos/id/237/40/40" },
    { name: "Bob", wins: 123, avatar: "https://picsum.photos/id/238/40/40" },
    { name: "Charlie", wins: 99, avatar: "https://picsum.photos/id/239/40/40" },
    { name: "Diana", wins: 87, avatar: "https://picsum.photos/id/240/40/40" },
    { name: "You", wins: 76, avatar: "" },
];

export function Leaderboard() {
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
