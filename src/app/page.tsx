import { Header } from '@/components/layout/header';
import { StatCard } from '@/components/dashboard/stat-card';
import { PlaysOverTimeChart } from '@/components/dashboard/plays-over-time-chart';
import { Leaderboard } from '@/components/dashboard/leaderboard';
import { RecentPlays } from '@/components/dashboard/recent-plays';
import { BookOpen, Trophy, Users, History } from 'lucide-react';

export default function DashboardPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Dashboard" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Games in Collection"
            value="73"
            icon={BookOpen}
            description="+2 this month"
          />
          <StatCard
            title="Total Sessions"
            value="1,284"
            icon={Users}
            description="+50 this month"
          />
          <StatCard
            title="Most Wins"
            value="You!"
            icon={Trophy}
            description="258 wins"
            valueClassName="text-lg"
          />
           <StatCard
            title="Most Played Game"
            value="Catan"
            icon={History}
            description="102 plays"
            valueClassName="text-lg"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8 lg:grid-cols-7">
            <div className="lg:col-span-4">
                <PlaysOverTimeChart />
            </div>
            <div className="lg:col-span-3">
                <Leaderboard />
            </div>
        </div>

        <RecentPlays />
      </main>
    </div>
  );
}
