import { Header } from "@/components/header";
import { AddGameDialog } from "@/components/games/add-game-dialog";
import { BggImportDialog } from "@/components/games/bgg-import-dialog";
import { GamesCatalog } from "@/components/games/games-catalog";
import { getGames } from "@/services/game-service";

export const revalidate = 0;

export default async function GamesPage() {
  const games = await getGames();
  return <div className="flex w-full flex-col">
    <Header title="Games"><BggImportDialog /><AddGameDialog /></Header>
    <main className="px-4 py-4 md:px-8 md:py-6"><GamesCatalog games={games} /></main>
  </div>;
}
