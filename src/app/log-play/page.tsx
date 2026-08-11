

import { Header } from '@/components/header';
import { RecordSessionDialog } from '@/components/log-play/record-session-dialog';
import { RecentPlays } from '@/components/dashboard/recent-plays';
import { Separator } from '@/components/ui/separator';
import { getGames } from '@/services/game-service';
import { getPlaySessions } from '@/services/play-session-service';

export const revalidate = 0;

export default async function LogPlayPage() {
  const [games, sessions] = await Promise.all([getGames(), getPlaySessions()]);
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Log a Play Session" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="flex items-center justify-between">
          <div></div>
          <RecordSessionDialog />
        </div>
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <h3 className="text-2xl font-bold tracking-tight">
              Ready to Play?
            </h3>
            <p className="text-sm text-muted-foreground">
              Click the button in the top right to log your latest game session.
            </p>
          </div>
        </div>
        <Separator className="my-4" />
        <RecentPlays games={games} sessions={sessions} />
      </main>
    </div>
  );
}
