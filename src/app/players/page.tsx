import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Header } from "@/components/header";
import { Meeple } from "@/components/meeple";
import { PlayerIdentityManager } from "@/components/players/player-identity-manager";
import { winRate } from "@/lib/calculations/plays";
import { requireHousehold } from "@/server/auth";
import { getPlayers } from "@/services/player-service";
import { getStatisticsData } from "@/services/statistics-service";

export const dynamic = "force-dynamic";

export default async function PlayersPage() {
  const [context, players, { sessions }] = await Promise.all([requireHousehold(), getPlayers(), getStatisticsData()]);
  const rows = new Map(players.map((player) => [player.id, { id: player.id, name: player.displayName, plays: 0, wins: 0, recent: [] as boolean[] }]));
  sessions.forEach((session) => session.players.forEach((entry) => {
    const row = rows.get(entry.playerId) ?? { id: entry.playerId, name: entry.name, plays: 0, wins: 0, recent: [] as boolean[] };
    row.plays += 1;
    if (entry.isWinner) row.wins += 1;
    if (row.recent.length < 8) row.recent.push(entry.isWinner);
    rows.set(entry.playerId, row);
  }));
  const ranked = [...rows.values()].sort((a, b) => b.wins - a.wins || b.plays - a.plays || a.name.localeCompare(b.name));
  const unlinked = !players.some((player) => player.isCurrentUser);

  return (
    <div className="flex w-full flex-col">
      <Header title="Players" description={`${ranked.length} people at the table`} />
      <main className="space-y-10 px-4 py-4 md:px-8 md:py-6">
        {ranked.length ? <ol className="divide-y rounded-xl bg-card">
          <li aria-hidden className="hidden grid-cols-[1fr_5rem_5rem_5rem_9rem] gap-4 px-5 py-3 text-sm text-muted-foreground md:grid"><span>Player</span><span className="text-right">Wins</span><span className="text-right">Plays</span><span className="text-right">Win rate</span><span className="text-right">Last 8, newest first</span></li>
          {ranked.map((row) => <li key={row.id}>
            <Link href={`/players/${encodeURIComponent(row.id)}`} className="grid min-h-16 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring md:grid-cols-[1fr_5rem_5rem_5rem_9rem] md:px-5">
              <span className="flex min-w-0 items-center gap-3"><Meeple id={row.id} className="h-8 w-8" /><span className="truncate text-lg font-semibold">{row.name}</span></span>
              <span className="text-right font-headline text-xl font-extrabold tabular-nums">{row.wins}<span className="ml-1 font-body text-sm font-normal text-muted-foreground md:hidden">of {row.plays}</span></span>
              <span className="hidden text-right tabular-nums md:block">{row.plays}</span>
              <span className="hidden text-right tabular-nums md:block">{row.plays ? `${winRate(row.wins, row.plays)}%` : "–"}</span>
              <span className="hidden justify-end gap-1 md:flex" role="img" aria-label={`${row.recent.filter(Boolean).length} wins in the last ${row.recent.length}`}>{row.recent.map((won, index) => <span key={index} className={won ? "h-3 w-3 rounded-[3px] bg-gold" : "h-3 w-3 rounded-[3px] bg-border"} />)}</span>
            </Link>
          </li>)}
        </ol> : <p className="rounded-xl bg-card p-8 text-muted-foreground">Players appear here after your first logged play.</p>}
        <details open={unlinked} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden"><ChevronDown aria-hidden className="h-5 w-5 -rotate-90 transition-transform group-open:rotate-0" />Your name and duplicate players</summary>
          <div className="mt-3"><PlayerIdentityManager players={players} canManage={context.role === "owner" || context.role === "admin"} /></div>
        </details>
      </main>
    </div>
  );
}
