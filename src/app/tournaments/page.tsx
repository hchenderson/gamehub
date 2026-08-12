
import { Header } from '@/components/header';
import { getTournamentTemplates, getTournaments } from '@/services/tournament-service';
import { getGames } from '@/services/game-service';
import { getPlayers } from '@/services/player-service';
import { CreateTournamentDialog } from '@/components/tournaments/create-tournament-dialog';
import { TournamentList } from '@/components/tournaments/tournament-list';

export const revalidate = 0;

export default async function TournamentsPage() {
    const [tournaments, games, players, templates] = await Promise.all([
        getTournaments(),
        getGames(),
        getPlayers(),
        getTournamentTemplates(),
    ]);

    return (
        <div className="flex min-h-screen w-full flex-col">
            <Header title="Tournaments">
                <div className="ml-auto">
                    <CreateTournamentDialog games={games} allPlayers={players} templates={templates} />
                </div>
            </Header>
            <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
                <TournamentList tournaments={tournaments} games={games} />
            </main>
        </div>
    );
}
