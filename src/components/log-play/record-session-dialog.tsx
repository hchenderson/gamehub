
"use client";

import { useState, useEffect, useRef } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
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
  score: z.coerce.number().finite().min(-1_000_000).max(1_000_000),
  isWinner: z.boolean().default(false),
  placement: z.preprocess((value) => value === "" || value == null ? undefined : value, z.coerce.number().int().min(1).max(100).optional()),
  team: z.string().max(40).optional(),
});

const logPlaySchema = z.object({
  clientRequestId: z.string().uuid(),
  gameId: z.string().min(1, 'Please select a game'),
  playTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  players: z.array(playerSchema).min(1, 'At least one player is required'),
  tournamentId: z.string().optional(),
  playedAt: z.string().optional(),
  notes: z.string().max(4000).optional(),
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
  const [recentPlayers, setRecentPlayers] = useState<LogPlayFormValues["players"]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [draftKey, setDraftKey] = useState("");
  const skipDraftWriteForKey = useRef("");
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      const fetchData = async () => {
        try {
          const { games: fetchedGames, tournaments: fetchedTournaments, players: fetchedPlayers, recentSession, draftKey: fetchedDraftKey } = await getGamesAndTournamentsForSession();
          setGames(fetchedGames);
          setTournaments(fetchedTournaments);
          setHouseholdPlayers(fetchedPlayers);
          setRecentPlayers(recentSession?.players.map((player) => ({ playerId: player.playerId, name: player.name, score: 0, isWinner: false, placement: undefined, team: player.team })) ?? []);
          setDraftKey(fetchedDraftKey);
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

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  const form = useForm<LogPlayFormValues>({
    resolver: zodResolver(logPlaySchema),
    defaultValues: {
      clientRequestId: crypto.randomUUID(),
      gameId: '',
      playTime: 60,
      players: [{ playerId: undefined, name: '', score: 0, isWinner: false }],
      tournamentId: 'none',
      playedAt: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open || !draftKey) return;
    const saved = window.localStorage.getItem(draftKey);
    if (saved) {
      try { form.reset(JSON.parse(saved) as LogPlayFormValues); } catch { window.localStorage.removeItem(draftKey); }
    }
    skipDraftWriteForKey.current = draftKey;
  }, [draftKey, form, open]);

  const draftValues = useWatch({ control: form.control });
  useEffect(() => {
    if (!open || !draftKey) return;
    if (skipDraftWriteForKey.current === draftKey) {
      skipDraftWriteForKey.current = "";
      return;
    }
    window.localStorage.setItem(draftKey, JSON.stringify(draftValues));
  }, [draftKey, draftValues, open]);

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
            playedAt: data.playedAt ? new Date(data.playedAt) : undefined,
        };
        await addPlaySession(submissionData as AddPlaySessionData);
        if (draftKey) window.localStorage.removeItem(draftKey);
        toast({
            title: 'Session Logged!',
            description: `Your play of ${games.find(g => g.id === data.gameId)?.name} has been recorded.`,
        });
        form.reset({ clientRequestId: crypto.randomUUID(), gameId: '', playTime: 60, players: [{ name: '', score: 0, isWinner: false }], tournamentId: 'none', playedAt: '', notes: '' });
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
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) setDraftKey(""); }}>
      <DialogTrigger asChild>
        <Button>Record Session</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record a Play Session</DialogTitle>
          <DialogDescription>
            Entries are saved as a local draft while you type{isOnline ? "." : " and will remain available until you reconnect."}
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
              <div className="flex flex-wrap items-center justify-between gap-2"><FormLabel>Players, teams & scores</FormLabel>{recentPlayers.length > 0 && <Button type="button" variant="outline" size="sm" onClick={() => form.setValue("players", recentPlayers)}>Use previous group</Button>}</div>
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
                  onClick={() => append({ playerId: undefined, name: '', score: 0, isWinner: false, placement: undefined, team: '' })}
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
              <Button type="button" variant="outline" onClick={() => { if (draftKey) window.localStorage.removeItem(draftKey); form.reset(); }}>Clear draft</Button>
              <Button type="submit" disabled={isSubmitting || !isOnline}>
                {isSubmitting ? 'Logging...' : isOnline ? 'Log Session' : 'Saved locally — reconnect to log'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
