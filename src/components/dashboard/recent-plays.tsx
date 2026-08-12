
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { PlaySession } from '@/services/play-session-service';
import type { Game } from '@/services/game-service';
import { formatDistanceToNow } from 'date-fns';
import { EditSessionDialog, type SerializablePlaySession } from '@/components/log-play/edit-session-dialog';

interface RecentPlay {
    gameName: string;
    winner: string;
    date: string;
    session: SerializablePlaySession;
}

function safelyGetDate(playedAt: string): Date {
    return new Date(playedAt);
}


function getRecentPlays(games: Game[], sessions: PlaySession[]): RecentPlay[] {
  const gamesMap = new Map<string, Game>(games.map((g) => [g.id, g]));

  // Ensure sessions are sorted by date, most recent first.
  const sortedSessions = [...sessions].sort((a, b) => {
    const dateA = safelyGetDate(a.playedAt).getTime();
    const dateB = safelyGetDate(b.playedAt).getTime();
    return dateB - dateA;
  });

  return sortedSessions
    .map((session) => {
      const game = gamesMap.get(session.gameId);
      const winner = session.players.find((p) => p.isWinner);
      
      const playedAtDate = safelyGetDate(session.playedAt);
      
      return {
        gameName: game?.name || 'Unknown Game',
        winner: winner?.name || 'Unknown',
        date: formatDistanceToNow(playedAtDate, { addSuffix: true }),
        session,
      };
    })
    .slice(0, 4); // Show the 4 most recent plays
}

export function RecentPlays({ games, sessions, canEdit = true }: { games: Game[]; sessions: PlaySession[]; canEdit?: boolean }) {
  const recentPlays = getRecentPlays(games, sessions);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Play History</CardTitle>
        <CardDescription>
          A log of your most recent game sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {recentPlays.length > 0 ? (
          <div className="space-y-4">
            {recentPlays.map((play) => (
              <div
                key={play.session.id}
                className="flex items-center gap-4 rounded-lg border p-3 hover:bg-muted/50 transition-colors"
              >
                <div className="grid gap-1 flex-1">
                  <p className="font-semibold">{play.gameName}</p>
                  {play.session.householdName && <p className="text-xs text-muted-foreground">{play.session.householdName}</p>}
                  <p className="text-sm text-muted-foreground">
                    Winner:{' '}
                    <span className="font-medium text-foreground">
                      {play.winner}
                    </span>
                  </p>
                </div>
                <div className="text-sm text-muted-foreground ml-auto whitespace-nowrap">
                  {play.date}
                </div>
                 {canEdit && play.session.canEdit !== false && <div className="ml-4">
                    <EditSessionDialog session={play.session} />
                </div>}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-muted-foreground py-8">
            <p>You haven't logged any play sessions yet.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
