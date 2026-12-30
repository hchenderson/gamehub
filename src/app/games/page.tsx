import Link from "next/link";
import { Header } from "@/components/header";
import { GameDialog } from "@/components/games/game-dialog";
import { BggImportDialog } from "@/components/games/bgg-import-dialog";
import { GamesCatalog } from "@/components/games/games-catalog";
import { Button } from "@/components/ui/button";
import { getGames } from "@/services/game-service";

export const revalidate = 0;

export default async function GamesPage() {
  const games = await getGames();
  return <div className="flex w-full flex-col">
    <Header title="Games"><Button asChild variant="outline"><Link href="/games/import">Upload a list</Link></Button><BggImportDialog /><GameDialog /></Header>
    <main className="px-4 py-4 md:px-8 md:py-6"><GamesCatalog games={games} /></main>
  </div>;
}
