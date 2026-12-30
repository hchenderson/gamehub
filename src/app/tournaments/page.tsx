import { Header } from "@/components/header";
import { CreateTournamentDialog } from "@/components/tournaments/create-tournament-dialog";
import { TournamentList } from "@/components/tournaments/tournament-list";
import { getGames } from "@/services/game-service";
import { getPlayers } from "@/services/player-service";
import { getTournamentTemplates, getTournaments } from "@/services/tournament-service";

export const revalidate = 0;

export default async function TournamentsPage() {
  const [tournaments, games, players, templates] = await Promise.all([getTournaments(), getGames(), getPlayers(), getTournamentTemplates()]);
  return <div className="flex w-full flex-col">
    <Header title="Tournaments"><CreateTournamentDialog games={games} allPlayers={players} templates={templates} /></Header>
    <main className="space-y-10 px-4 py-4 md:px-8 md:py-6"><TournamentList tournaments={tournaments} games={games} /></main>
  </div>;
}
