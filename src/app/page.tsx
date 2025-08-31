

import { Header } from '@/components/header';
import { StatCard } from '@/components/dashboard/stat-card';
import { PlaysOverTimeChart } from '@/components/dashboard/plays-over-time-chart';
import { Leaderboard } from '@/components/dashboard/leaderboard';
import { RecentPlays } from '@/components/dashboard/recent-plays';
import { BookOpen, Trophy, Users, History } from 'lucide-react';
import { getGames, Game } from '@/services/game-service';
import { getPlaySessions, PlaySession } from '@/services/play-session-service';
import { Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';

export const revalidate = 0;

function safelyGetDate(playedAt: any): Date {
    if (playedAt instanceof Timestamp) {
        return playedAt.toDate();
    }
    if (playedAt && typeof playedAt.seconds === 'number' && typeof playedAt.nanoseconds === 'number') {
        return new Timestamp(playedAt.seconds, playedAt.nanoseconds).toDate();
    }
    if (typeof playedAt === 'string') {
        const date = new Date(playedAt);
        if (!isNaN(date.getTime())) {
            return date;
        }
    }
    // As a final fallback, return a default date, though this indicates an issue with the data.
    return new Date();
}


async function getDashboardStats() {
  const [games, sessions] = await Promise.all([getGames(), getPlaySessions()]);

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
     const winCounts = sessions.flatMap(s => s.players)
        .filter(p => p.isWinner)
        .reduce((acc, player) => {
            acc[player.name] = (acc[player.name] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

     if (Object.keys(winCounts).length > 0) {
        const topPlayerName = Object.keys(winCounts).reduce((a, b) => winCounts[a] > winCounts[b] ? a : b);
        mostWins = { name: topPlayerName, wins: winCounts[topPlayerName] };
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
  };
}


export default async function DashboardPage() {
    const { totalGames, totalSessions, mostPlayedGame, mostWins, games, sessions, chartData } = await getDashboardStats();

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Dashboard" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Games in Collection"
            value={totalGames.toString()}
            icon={BookOpen}
          />
          <StatCard
            title="Total Sessions"
            value={totalSessions.toString()}
            icon={Users}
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

        <RecentPlays />
      </main>
    </div>
  );
}
