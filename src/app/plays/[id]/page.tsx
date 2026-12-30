import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/header";
import { PlayLogger } from "@/components/log-play/play-logger";
import { PlayDate } from "@/components/play-date";
import { ScoreSheet } from "@/components/play/score-sheet";
import { getGamesAndTournamentsForSession, getPlaySessionById, getPlaySessionRevisions } from "@/services/play-session-service";
import { getTournamentById } from "@/services/tournament-service";

export const dynamic = "force-dynamic";

export default async function EditPlayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [session, options] = await Promise.all([getPlaySessionById(id), getGamesAndTournamentsForSession()]);
  if (!session) notFound();
  const [revisions, tournament] = await Promise.all([getPlaySessionRevisions(id), session.tournamentId ? getTournamentById(session.tournamentId) : null]);
  const finished = tournament?.status === "Completed";
  const editable = session.canEdit && !finished;

  return <div className="flex w-full flex-col">
    <div className="px-4 pt-6 md:px-8"><Link href={`/games/${session.gameId}`} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />{session.gameNameSnapshot}</Link></div>
    <div className="-mt-4"><Header title={editable ? "Correct a play" : session.gameNameSnapshot} description={<PlayDate iso={session.playedAt} variant="long" />} /></div>
    <main className="space-y-12 px-4 py-4 md:px-8 md:py-6">
      {editable ? <PlayLogger {...options} editing={session} /> : <><p className="text-muted-foreground">{finished ? `This play counted toward ${tournament?.name}, which is finished, so its scores are locked.` : "Only the person who logged this play or a household admin can change it."}</p><ScoreSheet session={session} className="max-w-xl rounded-xl bg-card px-5" /></>}
      {revisions.length > 0 && <section aria-labelledby="changes"><h2 id="changes" className="text-xl font-bold">Earlier corrections</h2><ol className="mt-1 max-w-2xl divide-y">{revisions.map((revision) => <li key={revision.id} className="py-3"><p>{revision.reason}</p><p className="text-sm text-muted-foreground">{revision.changedByName}, <PlayDate iso={revision.changedAt} /></p></li>)}</ol></section>}
    </main>
  </div>;
}
