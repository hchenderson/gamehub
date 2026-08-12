

import { Header } from '@/components/header';
import { StatCard } from '@/components/dashboard/stat-card';
import { PlaysOverTimeChart } from '@/components/dashboard/plays-over-time-chart';
import { Leaderboard } from '@/components/dashboard/leaderboard';
import { RecentPlays } from '@/components/dashboard/recent-plays';
import { BookOpen, Trophy, Users, History } from 'lucide-react';
import { format } from 'date-fns';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { getStatisticsData } from '@/services/statistics-service';

export const revalidate = 0;

function safelyGetDate(playedAt: string): Date {
    const date = new Date(playedAt);
    if (Number.isNaN(date.getTime())) throw new Error("A play session contains an invalid date.");
    return date;
}


async function getDashboardStats(scope: "household" | "personal", days: number) {
  const { games, sessions, wins, winRate, streak, householdCount } = await getStatisticsData({ scope, days });

  const totalGames = games.length;
  const totalSessions = sessions.length;

  let mostPlayedGame = { name: 'N/A', plays: 0 };
  if (sessions.length > 0) {
    const playCounts = sessions.reduce((acc, session) => {
      acc[session.gameId] = (acc[session.gameId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    if (Object.keys(playCounts).length > 0) {
      const mostPlayedId = Object.keys(playCounts).reduce((a, b) =>
        playCounts[a] > playCounts[b] ? a : b
      );
      const mostPlayed = games.find((g) => g.id === mostPlayedId);
      
      if (mostPlayed) {
          mostPlayedGame = { name: mostPlayed.name, plays: playCounts[mostPlayedId] };
      }
    }
  }

  let mostWins = { name: 'N/A', wins: 0 };
  if (sessions.length > 0) {
     const winCounts = sessions.reduce((counts, session) => {
       session.players.filter((player) => player.isWinner).forEach((player) => {
         const key = player.userId ?? `${session.householdName ?? "household"}:${player.playerId}`;
         const entry = counts.get(key) ?? { name: player.name, wins: 0 };
         entry.wins += 1;
         counts.set(key, entry);
       });
       return counts;
     }, new Map<string, { name: string; wins: number }>());

     if (winCounts.size > 0) {
        mostWins = [...winCounts.values()].sort((left, right) => right.wins - left.wins || left.name.localeCompare(right.name))[0]!;
     }
  }

  const playsByMonth = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return { month: format(d, 'MMMM'), plays: 0 };
  }).reverse();

  const playsByMonthMap = new Map(playsByMonth.map(m => [m.month, m]));

  sessions.forEach(session => {
    const playedAtDate = safelyGetDate(session.playedAt);
    const month = format(playedAtDate, 'MMMM');
    if (playsByMonthMap.has(month)) {
      const current = playsByMonthMap.get(month)!;
      playsByMonthMap.set(month, { ...current, plays: current.plays + 1 });
    }
  });

  const chartData = Array.from(playsByMonthMap.values());


  return {
    totalGames,
    totalSessions,
    mostPlayedGame,
    mostWins,
    games,
    sessions,
    chartData,
    wins,
    winRate,
    streak,
    householdCount,
  };
}


export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ scope?: string; days?: string }> }) {
  const query = await searchParams;
  const scope = query.scope === "personal" ? "personal" : "household";
  const days = [30, 90, 180, 365].includes(Number(query.days)) ? Number(query.days) : 180;
  const { totalGames, totalSessions, mostPlayedGame, mostWins, games, sessions, chartData, wins, winRate, streak, householdCount } = await getDashboardStats(scope, days);

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Dashboard" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3"><div><p className="font-medium">{scope === "personal" ? `Private personal view across ${householdCount} household${householdCount === 1 ? "" : "s"}` : "Shared household view"}</p><p className="text-sm text-muted-foreground">Statistics include the last {days} days. Personal results are only visible to you.</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant={scope === "household" ? "default" : "outline"} asChild><Link href={`/?scope=household&days=${days}`}>Household</Link></Button><Button size="sm" variant={scope === "personal" ? "default" : "outline"} asChild><Link href={`/?scope=personal&days=${days}`}>My stats</Link></Button>{[30, 90, 180, 365].map((value) => <Button key={value} size="sm" variant={days === value ? "secondary" : "ghost"} asChild><Link href={`/?scope=${scope}&days=${value}`}>{value}d</Link></Button>)}</div></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Games in Collection"
            value={totalGames.toString()}
            icon={BookOpen}
          />
          <StatCard
            title={scope === "personal" ? "My Wins" : "Total Sessions"}
            value={String(scope === "personal" ? wins : totalSessions)}
            icon={Users}
            description={scope === "personal" ? `${winRate}% win rate · ${streak}-day streak` : undefined}
          />
          <StatCard
            title="Most Wins"
            value={mostWins.name}
            icon={Trophy}
            description={`${mostWins.wins} wins`}
            valueClassName="text-lg"
          />
           <StatCard
            title="Most Played Game"
            value={mostPlayedGame.name}
            icon={History}
            description={`${mostPlayedGame.plays} plays`}
            valueClassName="text-lg"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8 lg:grid-cols-7">
            <div className="lg:col-span-4">
                <PlaysOverTimeChart data={chartData} />
            </div>
            <div className="lg:col-span-3">
                <Leaderboard games={games} sessions={sessions} />
            </div>
        </div>

        <RecentPlays games={games} sessions={sessions} canEdit={scope === "household"} />
      </main>
    </div>
  );
}
