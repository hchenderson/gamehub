

import Image from 'next/image';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Header } from '@/components/layout/header';
import { AddGameDialog } from '@/components/games/add-game-dialog';
import { EditGameDialog } from '@/components/games/edit-game-dialog';
import { getGames, Game } from '@/services/game-service';
import { Users, Clock, Star, Palette } from 'lucide-react';

async function GamesList() {
  const games = await getGames();

  if (games.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm">
        <div className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-2xl font-bold tracking-tight">
            You have no games yet
          </h3>
          <p className="text-sm text-muted-foreground">
            You can start by adding a new game.
          </p>
          <div className="mt-4">
            <AddGameDialog />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {games.map((game) => (
        <Card key={game.id} className="flex flex-col">
          <CardHeader>
            <div className="flex items-start justify-between">
              <CardTitle className="text-xl">{game.name}</CardTitle>
              {game.isFavorite && (
                <div className="flex items-center gap-1 text-yellow-500">
                  <Star className="h-5 w-5 fill-current" />
                </div>
              )}
            </div>
            <CardDescription>{game.gameMechanic}</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span>
                  {game.minPlayers}-{game.maxPlayers} Players
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>
                  {game.minTime}-{game.maxTime} min
                </span>
              </div>
            </div>
             <div className="flex items-center gap-2 pt-2">
                <Palette className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">{game.boxColor}</span>
                <div className="h-4 w-4 rounded-full border" style={{ backgroundColor: game.boxColor.toLowerCase() }} />
              </div>
          </CardContent>
          <CardFooter className="flex-col items-start gap-2">
            <div className="flex gap-2">
              <Button variant="outline" size="sm">View Details</Button>
              <EditGameDialog game={game} />
            </div>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

export default function GamesPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="My Games">
        <AddGameDialog />
      </Header>
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <GamesList />
      </main>
    </div>
  );
}
