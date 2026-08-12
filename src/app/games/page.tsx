import { Header } from "@/components/header";
import { AddGameDialog } from "@/components/games/add-game-dialog";
import { BggImportDialog } from "@/components/games/bgg-import-dialog";
import { GamesCatalog } from "@/components/games/games-catalog";
import { getGames } from "@/services/game-service";

export const revalidate = 0;

export default async function GamesPage() {
  const games = await getGames();
  return <div className="flex min-h-screen w-full flex-col">
    <Header title="Game Library"><div className="ml-auto flex gap-2"><BggImportDialog /><AddGameDialog /></div></Header>
    <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6"><GamesCatalog games={games} /></main>
  </div>;
}
