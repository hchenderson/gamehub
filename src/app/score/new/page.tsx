import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/header";
import { NewGame } from "@/components/score/new-game";
import { getGames } from "@/services/game-service";
import { getPlayers } from "@/services/player-service";
import { getScoreTemplates } from "@/services/score-pad-service";

export const dynamic = "force-dynamic";

export default async function NewScorePage({ searchParams }: { searchParams: Promise<{ game?: string; template?: string }> }) {
  const [query, games, players, templates] = await Promise.all([searchParams, getGames(), getPlayers(), getScoreTemplates()]);
  return <div className="flex w-full flex-col">
    <div className="px-4 pt-6 md:px-8"><Link href="/score" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Keep score</Link></div>
    <div className="-mt-4"><Header title="New game" /></div>
    <main className="px-4 py-4 md:px-8 md:py-6"><NewGame games={games} players={players} templates={templates} initialGameId={games.some((game) => game.id === query.game && game.isPlayable) ? query.game : undefined} initialTemplateId={query.template} /></main>
  </div>;
}
