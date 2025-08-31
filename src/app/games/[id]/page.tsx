
import { getGameById, Game } from '@/services/game-service';
import { getPlaySessionsByGameId, PlaySession } from '@/services/play-session-service';
import { Header } from '@/components/layout/header';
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
import { Users, Clock, Palette, Star, Calendar, Trophy, Settings } from 'lucide-react';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { EditSessionDialog, type SerializablePlaySession } from '@/components/log-play/edit-session-dialog';

interface GameDetailsPageProps {
  params: {
    id: string;
  };
}

function safelyGetDate(playedAt: any): Date {
    if (playedAt instanceof Timestamp) {
        return playedAt.toDate();
    }
    if (playedAt && typeof playedAt.seconds === 'number' && typeof playedAt.nanoseconds === 'number') {
        return new Timestamp(playedAt.seconds, playedAt.nanoseconds).toDate();
    }
    return new Date(playedAt);
}

export default async function GameDetailsPage({ params }: GameDetailsPageProps) {
  const [game, sessions] = await Promise.all([
    getGameById(params.id),
    getPlaySessionsByGameId(params.id),
  ]);

  if (!game) {
    return (
      <div className="flex min-h-screen w-full flex-col">
        <Header title="Game Not Found" />
        <main className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <h2 className="text-2xl font-bold">Oops!</h2>
            <p className="text-muted-foreground">We couldn't find the game you were looking for.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title={game.name} />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
                 <CardTitle className="text-3xl font-headline">{game.name}</CardTitle>
                 {game.isFavorite && <Badge variant="secondary" className="text-yellow-500 border-yellow-500"><Star className="h-4 w-4 mr-1"/> Favorite</Badge>}
            </div>
            <CardDescription>{game.gameMechanic}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
             <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span>{game.minPlayers}-{game.maxPlayers} Players</span>
                </div>
                <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span>{game.minTime}-{game.maxTime} min</span>
                </div>
                <div className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{game.boxColor}</span>
                    <div className="h-4 w-4 rounded-full border" style={{ backgroundColor: game.boxColor.toLowerCase() }} />
                </div>
             </div>
          </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Play History</CardTitle>
                <CardDescription>A log of all recorded sessions for {game.name}.</CardDescription>
            </CardHeader>
            <CardContent>
                {sessions.length > 0 ? (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead><Calendar className="inline-block h-4 w-4 mr-1" />Date</TableHead>
                            <TableHead><Users className="inline-block h-4 w-4 mr-1" />Players</TableHead>
                            <TableHead><Trophy className="inline-block h-4 w-4 mr-1" />Winner</TableHead>
                            <TableHead className="text-right"><Settings className="inline-block h-4 w-4 mr-1" />Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sessions.map(session => {
                             const playedAtDate = safelyGetDate(session.playedAt);
                             const winner = session.players.find(p => p.isWinner);
                             const serializableSession: SerializablePlaySession = {
                               ...session,
                               playedAt: JSON.parse(JSON.stringify(session.playedAt)),
                             }
                             return (
                                <TableRow key={session.id}>
                                    <TableCell>{format(playedAtDate, 'PPP')}</TableCell>
                                    <TableCell>{session.players.map(p => p.name).join(', ')}</TableCell>
                                    <TableCell className="font-bold">{winner ? winner.name : 'N/A'}</TableCell>
                                    <TableCell className="text-right">
                                        <EditSessionDialog session={serializableSession} />
                                    </TableCell>
                                </TableRow>
                             )
                        })}
                    </TableBody>
                </Table>
                ) : (
                    <div className="text-center text-muted-foreground py-8">
                        <p>No play sessions have been logged for this game yet.</p>
                    </div>
                )}
            </CardContent>
        </Card>
      </main>
    </div>
  );
}
