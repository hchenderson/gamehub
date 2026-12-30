import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import { GameBox, range } from "@/components/games/game-box";
import { GameDialog } from "@/components/games/game-dialog";
import { GameMetadataDialog } from "@/components/games/game-metadata-dialog";
import { LendingDialog } from "@/components/games/lending-dialog";
import { Meeple } from "@/components/meeple";
import { PlayDate } from "@/components/play-date";
import { EditPlayLink } from "@/components/play/edit-play-link";
import { ScoreSheet } from "@/components/play/score-sheet";
import { Button } from "@/components/ui/button";
import { letteringStyle } from "@/lib/lettering";
import { resultHeadline, standings } from "@/lib/calculations/plays";
import { getGameLoansByGameId } from "@/services/game-loan-service";
import { getGameById, getGames } from "@/services/game-service";
import { getPlaySessionsByGameId } from "@/services/play-session-service";

export const revalidate = 0;

export default async function GameDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [game, games, sessions, loans] = await Promise.all([getGameById(id), getGames(), getPlaySessionsByGameId(id), getGameLoansByGameId(id)]);
  if (!game) notFound();

  const { scale, ...titleStyle } = letteringStyle(game.lettering);
  const ranking = standings(sessions);
  const averageTime = sessions.length ? Math.round(sessions.reduce((total, session) => total + session.playTime, 0) / sessions.length) : null;
  const facts: Array<[string, string]> = [
    ["Players", range(game.minPlayers, game.maxPlayers)],
    ["Minutes", range(game.minTime, game.maxTime)],
    ...(averageTime ? [["Your average", `${averageTime} min`] as [string, string]] : []),
    ...(game.yearPublished ? [["Published", String(game.yearPublished)] as [string, string]] : []),
    ...(game.boxColor ? [["Box", game.boxColor] as [string, string]] : []),
    ["Belongs to", game.ownershipScope === "personal" ? game.ownerDisplayName ?? "Its owner" : "Household"],
  ];

  return (
    <main className="space-y-12 px-4 py-6 md:px-8 md:py-9">
      <div>
        <Link href="/games" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Games</Link>
        <div className="mt-3 grid grid-cols-1 gap-6 sm:grid-cols-[12rem_1fr] md:gap-10 lg:grid-cols-[15rem_1fr]">
          <GameBox game={game} className="max-w-[11rem] sm:max-w-none" />
          <div className="min-w-0">
            <h1 className="text-4xl font-extrabold tracking-[-0.03em] md:text-5xl"><span style={{ ...titleStyle, fontSize: `${scale}em` }}>{game.name}</span>{game.isFavorite && <Star aria-label="Favorite" className="ml-3 inline h-7 w-7 fill-gold text-gold" />}</h1>
            <p className="mt-2 text-lg text-muted-foreground">{[game.gameMechanic, ...game.categories].filter(Boolean).join(", ")}</p>
            {game.description && <p className="mt-4 line-clamp-6 max-w-prose whitespace-pre-line">{game.description}</p>}
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">{facts.map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-headline text-lg font-bold">{value}</dd></div>)}</dl>
            {game.playRestriction && <p className="mt-5 max-w-prose rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{game.playRestriction}</p>}
            {game.ownershipScope === "personal" && !game.playRestriction && <p className="mt-5 max-w-prose rounded-md bg-muted px-4 py-3">{game.ownerDisplayName ?? "The owner"} has to be one of the players when this is logged.</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              {game.isPlayable && <><Button asChild><Link href={`/log-play?game=${game.id}`}>Log a play</Link></Button><Button asChild variant="outline"><Link href={`/score/new?game=${game.id}`}>Keep score</Link></Button></>}
              {game.canEdit && <><GameDialog game={game} /><GameMetadataDialog game={game} games={games} /></>}
              <LendingDialog game={game} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="history">
          <h2 id="history" className="text-xl font-bold">{sessions.length === 1 ? "1 play" : `${sessions.length} plays`}</h2>
          {sessions.length ? <ul className="mt-4 space-y-4">{sessions.map((session) => <li key={session.id} className="rounded-xl bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-sm text-muted-foreground"><PlayDate iso={session.playedAt} />, {session.playTime} min{session.rounds.length > 0 ? `, ${session.rounds.length} rounds` : ""}</p><h3 className="text-lg font-bold">{resultHeadline(session, game.name)}</h3></div>
              {session.canEdit && <EditPlayLink id={session.id} label={resultHeadline(session, game.name)} />}
            </div>
            <ScoreSheet session={session} className="mt-2" />
            {session.notes && <p className="mt-3 border-t pt-3 text-muted-foreground">{session.notes}</p>}
          </li>)}</ul> : <p className="mt-2 text-muted-foreground">Nobody has logged a play of this one yet.</p>}
        </section>

        <div className="space-y-12">
          {ranking.length > 0 && <section aria-labelledby="record"><h2 id="record" className="text-xl font-bold">Who wins it</h2>
            <ol className="mt-3 divide-y">{ranking.map((row) => <li key={row.key}><Link href={`/players/${encodeURIComponent(row.playerId)}`} className="flex min-h-12 items-center gap-3 py-2 hover:underline"><Meeple id={row.playerId} className="h-6 w-6" /><span className="flex-1 truncate font-medium">{row.name}</span><span className="text-sm text-muted-foreground"><strong className="font-headline text-base text-foreground">{row.wins}</strong> of {row.plays}</span></Link></li>)}</ol>
          </section>}
          {loans.length > 0 && <section aria-labelledby="loans"><h2 id="loans" className="text-xl font-bold">Lending history</h2>
            <ul className="mt-2 divide-y">{loans.map((loan) => <li key={loan.id} className="py-3"><p className="font-medium">{loan.borrowerName}</p><p className="text-sm text-muted-foreground">Lent <PlayDate iso={loan.checkedOutAt} />{loan.returnedAt ? <>, returned <PlayDate iso={loan.returnedAt} /></> : loan.dueAt ? <>, due <PlayDate iso={loan.dueAt} /></> : ", not returned yet"}</p></li>)}</ul>
          </section>}
        </div>
      </div>
    </main>
  );
}
