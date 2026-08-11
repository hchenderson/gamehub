
'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Header } from '@/components/header';
import { AddGameDialog } from '@/components/games/add-game-dialog';
import { EditGameDialog } from '@/components/games/edit-game-dialog';
import { getGames, Game } from '@/services/game-service';
import { Users, Clock, Star, Palette, SlidersHorizontal, Search } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

function GamesList({ allGames }: { allGames: Game[] }) {
  const [nameFilter, setNameFilter] = useState('');
  const [mechanicFilter, setMechanicFilter] = useState('');
  const [playersFilter, setPlayersFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('');
  const [boxColorFilter, setBoxColorFilter] = useState('');
  const [isFavoriteFilter, setIsFavoriteFilter] = useState(false);

  const filteredGames = useMemo(() => {
    let games = allGames;

    if (nameFilter) {
      games = games.filter(game => game.name.toLowerCase().includes(nameFilter.toLowerCase()));
    }
    if (boxColorFilter) {
        games = games.filter(game => game.boxColor && game.boxColor.toLowerCase().includes(boxColorFilter.toLowerCase()));
    }
    if (mechanicFilter) {
      games = games.filter(game => game.gameMechanic.toLowerCase().includes(mechanicFilter.toLowerCase()));
    }
    if (playersFilter) {
      const numPlayers = parseInt(playersFilter, 10);
      if (!isNaN(numPlayers)) {
        games = games.filter(game => game.minPlayers <= numPlayers && game.maxPlayers >= numPlayers);
      }
    }
    if (timeFilter) {
       const numTime = parseInt(timeFilter, 10);
       if (!isNaN(numTime)) {
        games = games.filter(game => game.minTime <= numTime && game.maxTime >= numTime);
       }
    }
    if (isFavoriteFilter) {
      games = games.filter(game => game.isFavorite);
    }

    return games;
  }, [allGames, nameFilter, mechanicFilter, playersFilter, timeFilter, boxColorFilter, isFavoriteFilter]);


  if (allGames.length === 0) {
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
    <>
        <Accordion type="single" collapsible className="w-full mb-4">
            <AccordionItem value="filters">
                <AccordionTrigger>
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4" />
                        <span>Filters</span>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                     <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 p-4 border rounded-lg">
                        <div className="space-y-2">
                            <Label htmlFor="name-filter">Game Name</Label>
                            <Input id="name-filter" placeholder="e.g. Catan" value={nameFilter} onChange={e => setNameFilter(e.target.value)} />
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="color-filter">Box Color</Label>
                            <Input id="color-filter" placeholder="e.g. Blue" value={boxColorFilter} onChange={e => setBoxColorFilter(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mechanic-filter">Game Mechanic</Label>
                            <Input id="mechanic-filter" placeholder="e.g. Deck-building" value={mechanicFilter} onChange={e => setMechanicFilter(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="players-filter">Players</Label>
                            <Input id="players-filter" type="number" placeholder="e.g. 4" value={playersFilter} onChange={e => setPlayersFilter(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="time-filter">Time (mins)</Label>
                            <Input id="time-filter" type="number" placeholder="e.g. 60" value={timeFilter} onChange={e => setTimeFilter(e.target.value)} />
                        </div>
                        <div className="flex items-end">
                            <div className="flex items-center space-x-2 pb-2">
                                <Checkbox id="favorite-filter" checked={isFavoriteFilter} onCheckedChange={(checked) => setIsFavoriteFilter(!!checked)} />
                                <Label htmlFor="favorite-filter">Favorites Only</Label>
                            </div>
                        </div>
                    </div>
                </AccordionContent>
            </AccordionItem>
        </Accordion>


      {filteredGames.length === 0 ? (
        <div className="text-center text-muted-foreground py-12">
            <Search className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No matching games</h3>
            <p className="mt-1 text-sm text-gray-500">Try adjusting your filters.</p>
        </div>
      ) : (
         <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredGames.map((game) => (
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
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/games/${game.id}`}>View Details</Link>
                    </Button>
                    <EditGameDialog game={game} />
                    </div>
                </CardFooter>
                </Card>
            ))}
        </div>
      )}
    </>
  );
}


export default function GamesPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // This is now a client component, but we'll fetch the data initially
  // and then let the list component manage its state.
  useEffect(() => {
    async function loadGames() {
      try {
        const fetchedGames = await getGames();
        setGames(fetchedGames);
      } catch {
        setLoadError('The game collection could not be loaded. Try refreshing the page.');
      } finally {
        setIsLoading(false);
      }
    }
    loadGames();
  }, [])


  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="My Games">
        <div className="ml-auto">
            <AddGameDialog />
        </div>
      </Header>
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        {isLoading ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">Loading games…</div>
        ) : loadError ? (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 text-destructive">{loadError}</div>
        ) : (
          <GamesList allGames={games} />
        )}
      </main>
    </div>
  );
}
