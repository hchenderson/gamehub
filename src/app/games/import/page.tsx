import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CsvImporter } from "@/components/games/csv-importer";
import { Header } from "@/components/header";
import { requireHousehold } from "@/server/auth";
import { getGames } from "@/services/game-service";

export const dynamic = "force-dynamic";

export default async function ImportGamesPage() {
  const [context, games] = await Promise.all([requireHousehold(), getGames()]);
  return <div className="flex w-full flex-col">
    <div className="px-4 pt-6 md:px-8"><Link href="/games" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Games</Link></div>
    <div className="-mt-4"><Header title="Upload a list of games" description={`You'll see every game before it's added to ${context.householdName}.`} /></div>
    <main className="px-4 py-4 md:px-8 md:py-6"><CsvImporter
      householdNames={games.filter((game) => game.ownershipScope === "household").map((game) => game.name)}
      personalNames={games.filter((game) => game.ownershipScope === "personal" && game.ownerUserId === context.user.uid).map((game) => game.name)}
    /></main>
  </div>;
}
