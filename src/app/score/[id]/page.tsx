import { notFound } from "next/navigation";
import { LivePad } from "@/components/score/live-pad";
import { getGames } from "@/services/game-service";
import { getPlayers } from "@/services/player-service";
import { getLiveGame } from "@/services/score-pad-service";
import { getActiveTournaments } from "@/services/tournament-service";

export const dynamic = "force-dynamic";

export default async function LiveScorePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [live, games, players, tournaments] = await Promise.all([getLiveGame(id), getGames(), getPlayers(), getActiveTournaments()]);
  if (!live) notFound();
  return <main className="px-4 py-4 md:px-8 md:py-8"><LivePad key={live.id} initial={live} game={games.find((game) => game.id === live.game.gameId)} players={players} tournaments={tournaments} /></main>;
}
