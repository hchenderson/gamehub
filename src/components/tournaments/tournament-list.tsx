import Link from "next/link";
import { Crown } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { Meeple } from "@/components/meeple";
import { EmptyState } from "@/components/ui/panel";
import type { Game } from "@/services/game-service";
import type { Tournament } from "@/services/tournament-service";

export const FORMAT_LABEL = { leaderboard: "Most wins", "round-robin": "Everyone plays everyone", "single-elimination": "Knockout" } as const;

/** Names of the recorded champions, falling back to the top of the final table for older records. */
export function championNames(tournament: Tournament) {
  if (tournament.status !== "Completed") return [];
  const names = (tournament.championPlayerIds ?? []).map((id) => tournament.finalStandings?.find((entry) => entry.playerId === id)?.name ?? tournament.playerNames[tournament.playerIds.indexOf(id)]).filter((name): name is string => Boolean(name));
  const top = tournament.finalStandings?.[0]?.name;
  return names.length ? names : top ? [top] : [];
}

export function TournamentList({ tournaments, games }: { tournaments: Tournament[]; games: Game[] }) {
  if (!tournaments.length) return <EmptyState title="No tournaments yet"><p>Run a knockout, have everyone play everyone, or just count wins over a few weeks.</p></EmptyState>;
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const groups = [["Being played", tournaments.filter((entry) => entry.status === "Active")], ["Finished", tournaments.filter((entry) => entry.status !== "Active")]] as const;

  return <>{groups.map(([title, entries]) => entries.length > 0 && <section key={title} aria-label={title}><h2 className="mb-3 text-xl font-bold">{title}</h2><ul className="space-y-3">{entries.map((tournament) => {
    const champions = championNames(tournament);
    const played = tournament.matches.filter((match) => match.playerIds.length > 1 && match.status === "completed").length;
    const total = tournament.matches.length - tournament.matches.filter((match) => match.status === "completed" && match.playerIds.length < 2).length;
    return <li key={tournament.id}><Link href={`/tournaments/${tournament.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl bg-card p-5 transition-colors hover:bg-card/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
      <span className="flex -space-x-5">{tournament.gameIds.slice(0, 3).map((id) => <span key={id} className="w-14"><GameBox game={gamesById.get(id) ?? { name: "Removed game", boxColor: "gray" }} className="rounded-[3px]" /></span>)}</span>
      <span className="min-w-0 flex-1 basis-48"><span className="block font-headline text-xl font-extrabold tracking-[-0.02em]">{tournament.name}</span><span className="block text-muted-foreground">{FORMAT_LABEL[tournament.format]}{total > 0 ? `, ${played} of ${total} matches played` : ""}</span></span>
      {champions.length ? <span className="flex items-center gap-2 font-semibold"><Crown aria-label="Champion" className="h-5 w-5 fill-gold text-gold" />{champions.join(" and ")}</span>
        : <span className="flex -space-x-1.5" role="img" aria-label={`Players: ${tournament.playerNames.join(", ")}`}>{tournament.playerIds.slice(0, 8).map((id) => <Meeple key={id} id={id} />)}</span>}
    </Link></li>;
  })}</ul></section>)}</>;
}
