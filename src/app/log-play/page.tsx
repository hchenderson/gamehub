import Link from "next/link";
import { Header } from "@/components/header";
import { PlayLogger } from "@/components/log-play/play-logger";
import { Button } from "@/components/ui/button";
import { getGamesAndTournamentsForSession } from "@/services/play-session-service";

export const revalidate = 0;

export default async function LogPlayPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const [{ game }, options] = await Promise.all([searchParams, getGamesAndTournamentsForSession()]);
  return (
    <div className="flex w-full flex-col">
      <Header title="Log a play"><Button asChild variant="outline"><Link href="/score">Still playing? Keep score</Link></Button></Header>
      <main className="px-4 py-4 md:px-8 md:py-6"><PlayLogger {...options} initialGameId={options.games.some((candidate) => candidate.id === game && candidate.isPlayable) ? game : undefined} /></main>
    </div>
  );
}
