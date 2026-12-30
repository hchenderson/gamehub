import Link from "next/link";
import { Header } from "@/components/header";
import { Shelf } from "@/components/dashboard/shelf";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { PlayDate } from "@/components/play-date";
import { PlayRow } from "@/components/play/play-row";
import { ScoreSheet } from "@/components/play/score-sheet";
import { Button } from "@/components/ui/button";
import { playsByGame, playsByMonth, resultHeadline, standings } from "@/lib/calculations/plays";
import { cn } from "@/lib/utils";
import { getStatisticsData } from "@/services/statistics-service";

export const revalidate = 0;

const RANGES = [["", "All time"], ["365", "Past year"], ["90", "90 days"], ["30", "30 days"]] as const;

function Choice({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <Link href={href} aria-current={active ? "true" : undefined} className={cn("flex min-h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:text-foreground", active && "bg-card text-foreground shadow-sm")}>{children}</Link>;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ scope?: string; days?: string }> }) {
  const query = await searchParams;
  const scope = query.scope === "personal" ? "personal" : "household";
  const range = RANGES.some(([value]) => value === query.days) ? query.days! : "";
  const { games, sessions, wins, winRate, streak } = await getStatisticsData({ scope, ...(range ? { days: Number(range) } : {}) });

  const link = (nextScope: string, nextRange: string) => {
    const parameters = new URLSearchParams({ ...(nextScope === "personal" ? { scope: "personal" } : {}), ...(nextRange ? { days: nextRange } : {}) });
    return parameters.size ? `/?${parameters}` : "/";
  };
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const counts = playsByGame(sessions);
  const gameHref = (id: string) => scope === "household" ? `/games/${id}` : undefined;
  const latest = sessions[0];
  const latestGame = latest && gamesById.get(latest.gameId);
  const ranking = standings(sessions).slice(0, 6);
  const mostWins = Math.max(1, ...ranking.map((row) => row.wins));
  const months = playsByMonth(sessions, 12);
  const busiest = Math.max(1, ...months.map((month) => month.plays));
  const owned = games.filter((game) => game.collectionStatus !== "wishlist");
  const shelf = [...owned].sort((a, b) => (counts.get(b.id)?.plays ?? 0) - (counts.get(a.id)?.plays ?? 0) || a.name.localeCompare(b.name));
  const waiting = owned.filter((game) => game.kind === "base" && game.availability === "available")
    .sort((a, b) => (counts.get(a.id)?.lastPlayedAt ?? "").localeCompare(counts.get(b.id)?.lastPlayedAt ?? "") || a.name.localeCompare(b.name)).slice(0, 4);

  return (
    <div className="flex w-full flex-col">
      <Header
        title={scope === "personal" ? "Your table" : "The table"}
        description={scope === "personal"
          ? `${sessions.length} plays, ${wins} wins, ${winRate}% win rate${streak > 1 ? `, ${streak} days in a row` : ""}`
          : `${owned.length} games, ${sessions.length} plays${range ? " in this period" : ""}`}
      >
        <nav aria-label="Whose plays" className="flex rounded-lg bg-muted p-1">
          <Choice href={link("household", range)} active={scope === "household"}>Household</Choice>
          <Choice href={link("personal", range)} active={scope === "personal"}>Just me</Choice>
        </nav>
        <nav aria-label="Time period" className="flex rounded-lg bg-muted p-1">
          {RANGES.map(([value, label]) => <Choice key={value} href={link(scope, value)} active={range === value}>{label}</Choice>)}
        </nav>
      </Header>

      <main className="space-y-12 px-4 py-4 md:px-8 md:py-6">
        {latest ? <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-[1.25fr_1fr]">
          <section aria-labelledby="latest" className="rounded-xl bg-card p-5 md:p-7">
            <div className="flex gap-5">
              <GameBox game={latestGame ?? { name: latest.gameNameSnapshot, boxColor: "" }} className="w-24 shrink-0 self-start md:w-32" />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground"><PlayDate iso={latest.playedAt} variant="long" /></p>
                <h2 id="latest" className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.02em] md:text-3xl">{resultHeadline(latest, latestGame?.name ?? latest.gameNameSnapshot)}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{latest.playTime} minutes{latest.rounds.length > 0 ? `, ${latest.rounds.length} rounds` : ""}</p>
                {latest.notes && <p className="mt-2 max-w-prose">{latest.notes}</p>}
              </div>
            </div>
            <ScoreSheet session={latest} className="mt-5 border-t" />
          </section>

          <section aria-labelledby="standings">
            <div className="flex items-baseline justify-between"><h2 id="standings" className="text-xl font-bold">Most wins</h2><Link href="/players" className="text-sm font-medium text-primary hover:underline">All players</Link></div>
            <ol className="mt-3 space-y-3">{ranking.map((row) => <li key={row.key} className="flex items-center gap-3">
              <Meeple id={row.playerId} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3"><span className="truncate font-medium">{row.name}</span><span className="whitespace-nowrap text-sm text-muted-foreground"><strong className="font-headline text-base text-foreground tabular-nums">{row.wins}</strong> of {row.plays}</span></div>
                <div aria-hidden className="mt-1 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-chart-1" style={{ width: `${(row.wins / mostWins) * 100}%` }} /></div>
              </div>
            </li>)}</ol>
          </section>
        </div> : <section className="rounded-xl bg-card p-8 md:p-12">
          <h2 className="text-2xl font-bold">{range ? "No plays in this period" : "No plays recorded yet"}</h2>
          <p className="mt-2 max-w-prose text-muted-foreground">{range ? "Choose a longer period, or log the game you just finished." : "Log your first game and the scores, standings and history will build from there."}</p>
          <Button asChild className="mt-5"><Link href="/log-play">Log a play</Link></Button>
        </section>}

        {shelf.length > 0 && <section aria-labelledby="shelf">
          <div className="flex items-baseline justify-between"><h2 id="shelf" className="text-xl font-bold">{scope === "personal" ? "Shelves you play from" : "Your shelf"}</h2><Link href="/games" className="text-sm font-medium text-primary hover:underline">All games</Link></div>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">Thicker boxes have been played more. Taller ones take longer.</p>
          <Shelf games={shelf.map((game) => ({ id: game.id, name: game.name, boxColor: game.boxColor, lettering: game.lettering, maxTime: game.maxTime, plays: counts.get(game.id)?.plays ?? 0, href: gameHref(game.id) }))} />
        </section>}

        {latest && <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-[1.25fr_1fr]">
          <section aria-labelledby="recent">
            <h2 id="recent" className="text-xl font-bold">Before that</h2>
            {sessions.length > 1
              ? <ul className="mt-1 divide-y">{sessions.slice(1, 7).map((session) => <PlayRow key={session.id} session={session} game={gamesById.get(session.gameId)} href={gameHref(session.gameId)} canEdit={scope === "household"} showHousehold={scope === "personal"} />)}</ul>
              : <p className="mt-2 text-muted-foreground">Earlier plays will appear here.</p>}
          </section>
          <div className="space-y-12">
            <section aria-labelledby="months">
              <h2 id="months" className="text-xl font-bold">Plays by month</h2>
              <ol className="mt-4 flex h-40 items-end gap-1.5">{months.map((month) => <li key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs text-muted-foreground">
                <span className="tabular-nums">{month.plays || <span className="sr-only">0</span>}</span>
                <span aria-hidden className="w-full rounded-t-[3px] bg-chart-1" style={{ height: `${(month.plays / busiest) * 68}%`, minHeight: 2 }} />
                <span><span aria-hidden>{month.label[0]}</span><span className="sr-only">{month.label}</span></span>
              </li>)}</ol>
            </section>
            {scope === "household" && !range && waiting.length > 0 && <section aria-labelledby="waiting">
              <h2 id="waiting" className="text-xl font-bold">Waiting the longest</h2>
              <ul className="mt-3 grid grid-cols-4 gap-3">{waiting.map((game) => {
                const last = counts.get(game.id)?.lastPlayedAt;
                return <li key={game.id}><Link href={`/games/${game.id}`} aria-label={game.name} className="block"><GameBox game={game} /></Link><p className="mt-1.5 text-xs text-muted-foreground">{last ? <PlayDate iso={last} /> : "Never played"}</p></li>;
              })}</ul>
            </section>}
          </div>
        </div>}
      </main>
    </div>
  );
}
