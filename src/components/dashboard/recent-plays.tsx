
import Image from 'next/image';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getPlaySessions, PlaySession } from '@/services/play-session-service';
import { getGames, Game } from '@/services/game-service';
import { formatDistanceToNow } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

async function getRecentPlays() {
  const [sessions, games] = await Promise.all([
    getPlaySessions(),
    getGames(),
  ]);

  const gamesMap = new Map<string, Game>(games.map((g) => [g.id, g]));

  return sessions
    .map((session) => {
      const game = gamesMap.get(session.gameId);
      const winner = session.players.find((p) => p.isWinner);
      
      // Firestore returns a Timestamp object, which has a toDate() method.
      // The service now returns it as a Timestamp, so we can convert it here.
      const playedAtDate = session.playedAt instanceof Timestamp ? session.playedAt.toDate() : new Date(session.playedAt);


      return {
        game: game?.name || 'Unknown Game',
        winner: winner?.name || 'Unknown',
        date: formatDistanceToNow(playedAtDate, { addSuffix: true }),
        image: `https://picsum.photos/seed/${game?.id || 'default'}/200/150`,
        hint: 'board game',
      };
    })
    .slice(0, 4); // Show the 4 most recent plays
}

export async function RecentPlays() {
  const recentPlays = await getRecentPlays();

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
            {recentPlays.map((play, index) => (
              <div
                key={index}
                className="flex items-center gap-4 rounded-lg border p-3 hover:bg-muted/50 transition-colors"
              >
                <Image
                  alt={`${play.game} cover`}
                  className="aspect-[4/3] rounded-md object-cover"
                  height="75"
                  src={play.image}
                  width="100"
                  data-ai-hint={play.hint}
                />
                <div className="grid gap-1 flex-1">
                  <p className="font-semibold">{play.game}</p>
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
