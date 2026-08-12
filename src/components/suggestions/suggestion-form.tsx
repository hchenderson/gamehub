
"use client";

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Game } from '@/services/game-service';
import { getSuggestionData } from '@/services/suggestion-service';
import { useToast } from '@/hooks/use-toast';
import { Clock, Users } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

const suggestionSchema = z.object({
  gameMechanic: z.string().optional(),
  numPlayers: z.coerce.number().min(1, 'Must have at least 1 player'),
  playTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  playHistory: z.enum(['least-recent', 'most-recent']),
  isFavorite: z.boolean().default(false),
});

type SuggestionFormValues = z.infer<typeof suggestionSchema>;

export function SuggestionForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [suggestions, setSuggestions] = useState<Game[]>([]);
  const { toast } = useToast();

  const form = useForm<SuggestionFormValues>({
    resolver: zodResolver(suggestionSchema),
    defaultValues: {
      numPlayers: 2,
      playTime: 60,
      playHistory: 'least-recent',
      gameMechanic: '',
      isFavorite: false,
    },
  });

  const onSubmit = async (data: SuggestionFormValues) => {
    setIsSubmitting(true);
    setSuggestions([]);
    try {
      const { games, sessions } = await getSuggestionData();

      const filteredGames = games.filter(game => {
        const matchesPlayers = data.numPlayers >= game.minPlayers && data.numPlayers <= game.maxPlayers;
        const matchesTime = data.playTime >= game.minTime && data.playTime <= game.maxTime;
        const matchesMechanic = data.gameMechanic
          ? game.gameMechanic.toLowerCase().includes(data.gameMechanic.toLowerCase())
          : true;
        const matchesFavorite = data.isFavorite ? game.isFavorite === true : true;
        const canPlay = game.collectionStatus !== 'wishlist' && game.availability === 'available' && game.kind === 'base';
        return matchesPlayers && matchesTime && matchesMechanic && matchesFavorite && canPlay;
      });

      if (filteredGames.length === 0) {
         toast({
            title: 'No Games Found',
            description: "We couldn't find any games in your collection matching those criteria.",
        });
        setIsSubmitting(false);
        return;
      }

      const lastPlayedMap = new Map<string, number>();
      sessions.forEach(session => {
        const playedAt = new Date(session.playedAt).getTime();
        if (!lastPlayedMap.has(session.gameId) || playedAt > lastPlayedMap.get(session.gameId)!) {
            lastPlayedMap.set(session.gameId, playedAt);
        }
      });
      
      filteredGames.sort((a, b) => {
        const lastPlayedA = lastPlayedMap.get(a.id) || 0;
        const lastPlayedB = lastPlayedMap.get(b.id) || 0;

        if (data.playHistory === 'least-recent') {
            return lastPlayedA - lastPlayedB;
        } else {
            return lastPlayedB - lastPlayedA;
        }
      });

      setSuggestions(filteredGames);

    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error getting suggestions',
        description: 'There was a problem generating suggestions. Please try again.',
      });
      console.error('Error getting suggestions: ', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Find a Game to Play</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="gameMechanic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Game Mechanic</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Deck-building" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="numPlayers"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Number of Players</FormLabel>
                      <FormControl>
                        <Input type="number" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="playTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Time Available (mins)</FormLabel>
                      <FormControl>
                        <Input type="number" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="playHistory"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Play History</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select preference" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="least-recent">Haven't played in a while</SelectItem>
                          <SelectItem value="most-recent">Played recently</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

               <FormField
                control={form.control}
                name="isFavorite"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                      <FormControl>
                      <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                      />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                      <FormLabel>
                          Favorites only
                      </FormLabel>
                      <FormDescription>
                          Only show games from your favorites list.
                      </FormDescription>
                      </div>
                  </FormItem>
                )}
              />


              <Button type="submit" disabled={isSubmitting} className="w-full md:w-auto">
                {isSubmitting ? 'Finding Games...' : 'Get Suggestions'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
      
      {suggestions.length > 0 && (
        <div className="mt-8">
            <h2 className="text-2xl font-headline mb-4">Your Suggested Games</h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {suggestions.map((game) => (
                     <Card key={game.id} className="flex flex-col">
                        <CardHeader>
                            <CardTitle className="text-xl">{game.name}</CardTitle>
                            <p className="text-xs font-medium text-muted-foreground">{game.ownershipScope === "personal" ? `Personal · ${game.ownerDisplayName ?? "Owner"} must play` : "Household game"}</p>
                        </CardHeader>
                        <CardContent className="flex-1 space-y-4">
                            <p className="text-sm text-muted-foreground">{game.gameMechanic}</p>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                                <div className="flex items-center gap-2">
                                    <Users className="h-4 w-4 text-muted-foreground" />
                                    <span>{game.minPlayers}-{game.maxPlayers} Players</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-muted-foreground" />
                                    <span>{game.minTime}-{game.maxTime} min</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
      )}
    </>
  );
}
