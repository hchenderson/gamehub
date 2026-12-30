
'use client';

import { Tournament } from '@/services/tournament-service';
import { Game } from '@/services/game-service';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

interface TournamentListProps {
  tournaments: Tournament[];
  games: Game[];
}

export function TournamentList({ tournaments, games }: TournamentListProps) {
  if (tournaments.length === 0) {
    return (
      <div className="flex flex-1 items-center px-6 py-16 justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            You have no tournaments yet
          </h3>
          <p className="text-sm text-muted-foreground">
            Get started by creating a new tournament.
          </p>
        </div>
      </div>
    );
  }

  const gamesMap = new Map(games.map(g => [g.id, g.name]));

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {tournaments.map(tournament => (
        <Link href={`/tournaments/${tournament.id}`} key={tournament.id} className="block hover:shadow-lg transition-shadow duration-200 rounded-lg">
            <Card className="h-full">
            <CardHeader>
                <div className="flex items-start justify-between">
                    <CardTitle>{tournament.name}</CardTitle>
                    <Badge variant={tournament.status === 'Active' ? 'default' : 'secondary'}>
                        {tournament.status}
                    </Badge>
                </div>
                <CardDescription>
                    {tournament.gameIds.map(id => gamesMap.get(id) || 'Unknown').join(', ')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div>
                <h4 className="text-sm font-medium mb-2">Players</h4>
                <div className="flex flex-wrap gap-1">
                    {tournament.playerNames.map(name => (
                    <Badge key={name} variant="outline">{name}</Badge>
                    ))}
                </div>
                </div>
            </CardContent>
            </Card>
        </Link>
      ))}
    </div>
  );
}
