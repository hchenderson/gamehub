

import { getGameById } from '@/services/game-service';
import { getPlaySessionsByGameId } from '@/services/play-session-service';
import { Header } from '@/components/header';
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
import { EditSessionDialog, type SerializablePlaySession } from '@/components/log-play/edit-session-dialog';
import { getGameLoansByGameId } from '@/services/game-loan-service';
import { LendingDialog } from '@/components/games/lending-dialog';

export const revalidate = 0;

interface GameDetailsPageProps {
  params: Promise<{
    id: string;
  }>;
}

function safelyGetDate(playedAt: string): Date {
    return new Date(playedAt);
}

export default async function GameDetailsPage({ params }: GameDetailsPageProps) {
  const { id } = await params;
  const [game, sessions, loans] = await Promise.all([
    getGameById(id),
    getPlaySessionsByGameId(id),
    getGameLoansByGameId(id),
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
            <div className="flex flex-wrap gap-2"><Badge variant={game.ownershipScope === "personal" ? "default" : "secondary"}>{game.ownershipScope === "personal" ? `Personal · ${game.ownerDisplayName ?? "Owner"}` : "Household game"}</Badge><Badge variant="outline">{game.availability}</Badge><Badge variant="outline">{game.collectionStatus}</Badge></div>
          </CardHeader>
          <CardContent className="space-y-4">
             {game.ownershipScope === "personal" && <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">This game can only be logged when {game.ownerDisplayName ?? "its owner"}&apos;s linked household player is included in the session.</p>}
             {game.playRestriction && <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{game.playRestriction}</p>}
             <LendingDialog game={game} />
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
          <CardHeader><CardTitle>Loan history</CardTitle><CardDescription>Checkout and return records retained for this household.</CardDescription></CardHeader>
          <CardContent>{loans.length ? <Table><TableHeader><TableRow><TableHead>Borrower</TableHead><TableHead>Checked out</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead></TableRow></TableHeader><TableBody>{loans.map((loan) => <TableRow key={loan.id}><TableCell>{loan.borrowerName}</TableCell><TableCell>{format(new Date(loan.checkedOutAt), 'PPP')}</TableCell><TableCell>{loan.dueAt ? format(new Date(loan.dueAt), 'PPP') : '—'}</TableCell><TableCell>{loan.returnedAt ? format(new Date(loan.returnedAt), 'PPP') : <Badge>Active</Badge>}</TableCell></TableRow>)}</TableBody></Table> : <p className="py-6 text-center text-sm text-muted-foreground">No loans recorded.</p>}</CardContent>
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
                             const winners = session.players.filter(p => p.isWinner);
                             const serializableSession: SerializablePlaySession = JSON.parse(JSON.stringify(session));
                             return (
                                <TableRow key={session.id}>
                                    <TableCell>{format(playedAtDate, 'PPP')}</TableCell>
                                    <TableCell>{session.players.map(p => `${p.name}${p.role ? ` (${p.role})` : ''}${p.faction ? ` · ${p.faction}` : ''}`).join(', ')}{session.rounds.length > 0 && <span className="ml-2 text-xs text-muted-foreground">{session.rounds.length} rounds</span>}</TableCell>
                                    <TableCell className="font-bold">{session.resultType === 'cooperative' ? `Group ${session.cooperativeOutcome ?? 'result unknown'}` : winners.length ? winners.map((winner) => winner.name).join(', ') : 'N/A'}</TableCell>
                                    <TableCell className="text-right">
                                        {session.canEdit && <EditSessionDialog session={serializableSession} />}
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
