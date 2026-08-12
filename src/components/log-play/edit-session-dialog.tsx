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
import { PlusCircle, Trash2, Pencil } from 'lucide-react';
import type { Game } from '@/services/game-service';
import {
  getGamesAndTournamentsForSession,
  updatePlaySession,
  type PlaySession,
} from '@/services/play-session-service';
import type { Tournament } from '@/services/tournament-service';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DeleteSessionDialog } from './delete-session-dialog';


const playerSchema = z.object({
  playerId: z.string().optional(),
  name: z.string().min(1, 'Player name is required'),
  score: z.coerce.number().finite().min(-1_000_000).max(1_000_000),
  isWinner: z.boolean().default(false),
  placement: z.preprocess((value) => value === "" || value == null ? undefined : value, z.coerce.number().int().min(1).max(100).optional()),
  team: z.string().max(40).optional(),
});

const logPlaySchema = z.object({
  gameId: z.string().min(1, 'Please select a game'),
  playTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  players: z.array(playerSchema).min(1, 'At least one player is required'),
  tournamentId: z.string().optional(),
  playedAt: z.string().min(1, 'Choose when the game was played'),
  notes: z.string().max(4000).optional(),
}).refine(data => {
    const winnerCount = data.players.filter(p => p.isWinner).length;
    return winnerCount >= 1;
}, {
    message: "At least one player must be marked as the winner.",
    path: ["players"],
});

type LogPlayFormValues = z.infer<typeof logPlaySchema>;

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

// Create a serializable version of the PlaySession for client components
export type SerializablePlaySession = Omit<PlaySession, 'playedAt' | 'updatedAt'> & {
  playedAt: string;
  updatedAt?: string;
};

interface EditSessionDialogProps {
  session: SerializablePlaySession;
}


export function EditSessionDialog({ session }: EditSessionDialogProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [games, setGames] = useState<Game[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      const fetchData = async () => {
        try {
          const data = await getGamesAndTournamentsForSession();
          setGames(data.games);
          setTournaments(data.tournaments);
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
      gameId: session.gameId,
      playTime: session.playTime,
      players: session.players,
      tournamentId: session.tournamentId || 'none',
      playedAt: toLocalDateTime(session.playedAt),
      notes: session.notes ?? '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "players",
  });

  const onSubmit = async (data: LogPlayFormValues) => {
    setIsSubmitting(true);
    try {
        const updateData = {
            ...data,
            playedAt: new Date(data.playedAt),
            tournamentId: data.tournamentId === 'none' ? null : data.tournamentId,
        }
        await updatePlaySession(session.id, updateData);
        toast({
            title: 'Session Updated!',
            description: `Your play session has been successfully updated.`,
        });
        setOpen(false);
    } catch (error) {
        toast({
            variant: "destructive",
            title: 'Error Updating Session',
            description: 'There was a problem saving your changes. Please try again.',
        });
        console.error("Error updating session: ", error);
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon">
            <Pencil className="h-4 w-4" />
            <span className="sr-only">Edit Session</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit Play Session</DialogTitle>
          <DialogDescription>
            Update the details of this game session.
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="playedAt" render={({ field }) => <FormItem><FormLabel>Date and time</FormLabel><FormControl><Input type="datetime-local" {...field} /></FormControl><FormMessage /></FormItem>} />
              <FormField control={form.control} name="notes" render={({ field }) => <FormItem><FormLabel>Notes</FormLabel><FormControl><Input placeholder="Optional table notes" {...field} /></FormControl><FormMessage /></FormItem>} />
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
              <FormLabel>Players, teams & scores</FormLabel>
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
                                <Input placeholder="Player name" {...field} />
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                        <FormField control={form.control} name={`players.${index}.placement`} render={({ field }) => <FormItem className="w-20"><FormLabel className="text-xs">Place</FormLabel><FormControl><Input type="number" min={1} {...field} value={field.value ?? ""} /></FormControl></FormItem>} />
                        <FormField control={form.control} name={`players.${index}.team`} render={({ field }) => <FormItem className="w-24"><FormLabel className="text-xs">Team</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl></FormItem>} />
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
                  onClick={() => append({ name: '', score: 0, isWinner: false, placement: undefined, team: '' })}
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

            <DialogFooter className="justify-between">
              <DeleteSessionDialog sessionId={session.id} onClose={() => setOpen(false)} />
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
