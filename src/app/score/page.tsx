import Link from "next/link";
import { Plus } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { Header } from "@/components/header";
import { PlayDate } from "@/components/play-date";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { describeSettings, leadingSeats, scoreSeat } from "@/lib/score-pad";
import { getGames } from "@/services/game-service";
import { getLiveGames, getScoreTemplates } from "@/services/score-pad-service";

export const dynamic = "force-dynamic";

export default async function ScorePage() {
  const [games, live, templates] = await Promise.all([getGames(), getLiveGames(), getScoreTemplates()]);
  const byId = new Map(games.map((game) => [game.id, game]));
  return <div className="flex w-full flex-col">
    <Header title="Keep score" description="Score a game while you play it"><Button asChild className="h-12 px-5 text-base"><Link href="/score/new"><Plus aria-hidden />New game</Link></Button></Header>
    <main className="space-y-12 px-4 py-4 md:px-8 md:py-6">
      {live.length ? <section aria-labelledby="unfinished"><h2 id="unfinished" className="text-xl font-bold">Pick up where you left off</h2>
        <ul className="mt-3 grid gap-3 lg:grid-cols-2">{live.map(({ id, game }) => {
          const box = byId.get(game.gameId);
          const leaders = leadingSeats(game);
          return <li key={id}><Link href={`/score/${id}`} className="flex h-full gap-4 rounded-xl bg-card p-4 hover:shadow-[inset_0_0_0_1px_hsl(var(--input))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
            <GameBox game={box ?? { name: "Unknown game", boxColor: "" }} className="w-16 shrink-0 self-start" />
            <span className="min-w-0 flex-1"><span className="block truncate font-headline text-lg font-bold">{box?.name ?? "A game no longer on the shelf"}</span>
              <span className="block text-sm text-muted-foreground"><PlayDate iso={game.startedAt} />{game.settings.rounds !== "none" && `, ${game.settings.roundName.toLocaleLowerCase()} ${game.rounds.length}`}{game.resumedAt ? "" : ", saved for later"}</span>
              <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{game.seats.map((seat) => <span key={seat.id} className={leaders.has(seat.id) ? "font-semibold" : ""}>{seat.name} <span className="font-headline tabular-nums">{scoreSeat(game, seat.id).total}</span></span>)}</span>
            </span>
          </Link></li>;
        })}</ul>
      </section> : <EmptyState title="No game under way">Start one and the pad adds everything up. Finish it to log the play, or save it and carry on another day.</EmptyState>}

      <section aria-labelledby="templates"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="templates" className="text-xl font-bold">Scoring templates</h2><Button asChild variant="outline"><Link href="/score/templates/new"><Plus aria-hidden />New template</Link></Button></div>
        {templates.length ? <ul className="mt-2 divide-y">{templates.map((template) => <li key={template.id} className="flex items-center gap-3 py-2">
          <Link href={`/score/templates/${template.id}`} className="min-w-0 flex-1 py-1 hover:underline"><span className="block font-medium">{template.name}</span><span className="block text-sm text-muted-foreground">{template.gameId && byId.has(template.gameId) ? `${byId.get(template.gameId)!.name}. ` : ""}{describeSettings(template.settings)}</span></Link>
          <Button asChild variant="outline" size="sm"><Link href={`/score/new?template=${template.id}`} aria-label={`Play with ${template.name}`}>Play</Link></Button>
        </li>)}</ul> : <p className="mt-2 max-w-prose text-muted-foreground">Set up rounds, bonuses and multipliers once for a game, and they&apos;re ready every time you play it.</p>}
      </section>
    </main>
  </div>;
}
