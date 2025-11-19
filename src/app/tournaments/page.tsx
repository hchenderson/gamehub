
import { Header } from '@/components/header';
import { getTournaments } from '@/services/tournament-service';
import { getGames } from '@/services/game-service';
import { getPlaySessions } from '@/services/play-session-service';
import { CreateTournamentDialog } from '@/components/tournaments/create-tournament-dialog';
import { TournamentList } from '@/components/tournaments/tournament-list';

export const revalidate = 0;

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

export default async function TournamentsPage() {
    const [tournaments, games, players] = await Promise.all([
        getTournaments(),
        getGames(),
        getPlayers(),
    ]);

    return (
        <div className="flex min-h-screen w-full flex-col">
            <Header title="Tournaments">
                <div className="ml-auto">
                    <CreateTournamentDialog games={games} allPlayers={players} />
                </div>
            </Header>
            <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
                <TournamentList tournaments={tournaments} games={games} />
            </main>
        </div>
    );
}
