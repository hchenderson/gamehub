
"use client";

import { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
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
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2 } from 'lucide-react';
import { type Game } from '@/services/game-service';
import { addPlaySession, type AddPlaySessionData, getGamesAndTournamentsForSession } from '@/services/play-session-service';
import { type Tournament } from '@/services/tournament-service';
import { type HouseholdPlayer } from '@/services/player-service';
import { ScrollArea } from '@/components/ui/scroll-area';

const playerSchema = z.object({
  playerId: z.string().optional(),
  name: z.string().min(1, 'Player name is required'),
  score: z.coerce.number().min(0, 'Score must be a positive number'),
  isWinner: z.boolean().default(false),
});

const logPlaySchema = z.object({
  gameId: z.string().min(1, 'Please select a game'),
  playTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  players: z.array(playerSchema).min(1, 'At least one player is required'),
  tournamentId: z.string().optional(),
}).refine(data => {
    const winnerCount = data.players.filter(p => p.isWinner).length;
    return winnerCount >= 1;
}, {
    message: "At least one player must be marked as the winner.",
    path: ["players"],
});

type LogPlayFormValues = z.infer<typeof logPlaySchema>;


export function RecordSessionDialog() {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [games, setGames] = useState<Game[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [householdPlayers, setHouseholdPlayers] = useState<HouseholdPlayer[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      const fetchData = async () => {
        try {
          const { games: fetchedGames, tournaments: fetchedTournaments, players: fetchedPlayers } = await getGamesAndTournamentsForSession();
          setGames(fetchedGames);
          setTournaments(fetchedTournaments);
          setHouseholdPlayers(fetchedPlayers);
        } catch (error) {
          toast({
            variant: "destructive",
            title: 'Error Fetching Data',
            description: 'Could not load games or tournaments. Please try again.',
          });
          console.error("Error fetching data: ", error);
        }
      };
      fetchData();
    }
  }, [open, toast]);

  const form = useForm<LogPlayFormValues>({
    resolver: zodResolver(logPlaySchema),
    defaultValues: {
      gameId: '',
      playTime: 60,
      players: [{ playerId: undefined, name: '', score: 0, isWinner: false }],
      tournamentId: 'none',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "players",
  });

  const onSubmit = async (data: LogPlayFormValues) => {
    setIsSubmitting(true);
    try {
        const submissionData = {
            ...data,
            tournamentId: data.tournamentId === 'none' ? undefined : data.tournamentId,
        };
        await addPlaySession(submissionData as AddPlaySessionData);
        toast({
            title: 'Session Logged!',
            description: `Your play of ${games.find(g => g.id === data.gameId)?.name} has been recorded.`,
        });
        form.reset();
        setOpen(false);
    } catch (error) {
        toast({
            variant: "destructive",
            title: 'Error Logging Session',
            description: 'There was a problem saving your session. Please try again.',
        });
        console.error("Error logging session: ", error);
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Record Session</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record a Play Session</DialogTitle>
          <DialogDescription>
            Enter the details of your game session below.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <FormField
                control={form.control}
                name="gameId"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Game Played</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a game" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        {games.length === 0 ? (
                            <SelectItem value="loading" disabled>Loading games...</SelectItem>
                        ) : (
                            games.map(game => (
                                <SelectItem key={game.id} value={game.id}>{game.name}</SelectItem>
                            ))
                        )}
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="playTime"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Time (mins)</FormLabel>
                    <FormControl>
                        <Input type="number" placeholder="e.g. 60" {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
            </div>
             <FormField
              control={form.control}
              name="tournamentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tournament (Optional)</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a tournament" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {tournaments.map(tournament => (
                        <SelectItem key={tournament.id} value={tournament.id}>{tournament.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <FormLabel>Players & Scores</FormLabel>
              <ScrollArea className="h-60 rounded-md border mt-2">
                <div className="p-4 space-y-3">
                  {fields.map((field, index) => (
                    <div key={field.id} className="flex items-end gap-2 p-3 border rounded-md bg-muted/50">
                      <FormField
                        control={form.control}
                        name={`players.${index}.name`}
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormLabel className="text-xs">Player</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Player name"
                                list="household-player-options"
                                {...field}
                                onChange={(event) => {
                                  field.onChange(event);
                                  const match = householdPlayers.find((player) => player.displayName.trim().toLocaleLowerCase() === event.target.value.trim().toLocaleLowerCase());
                                  form.setValue(`players.${index}.playerId`, match?.id);
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`players.${index}.score`}
                        render={({ field }) => (
                          <FormItem className="w-24">
                            <FormLabel className="text-xs">Score</FormLabel>
                            <FormControl>
                              <Input type="number" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`players.${index}.isWinner`}
                        render={({ field }) => (
                          <FormItem className="flex flex-col items-center justify-center space-y-2">
                            <FormLabel className="text-xs">Winner</FormLabel>
                            <FormControl>
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => remove(index)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append({ playerId: undefined, name: '', score: 0, isWinner: false })}
                  className="mt-3"
                >
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Add Player
                </Button>
                 <FormMessage>
                    {form.formState.errors.players && typeof form.formState.errors.players === 'object' && 'message' in form.formState.errors.players && (
                        <span>{form.formState.errors.players.message as string}</span>
                    )}
                 </FormMessage>
            </div>

            <datalist id="household-player-options">
              {householdPlayers.map((player) => <option key={player.id} value={player.displayName} />)}
            </datalist>
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Logging...' : 'Log Session'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
