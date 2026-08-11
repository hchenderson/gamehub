
"use client";

import { useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { useToast } from '@/hooks/use-toast';
import { addTournament, type AddTournamentData } from '@/services/tournament-service';
import { Game } from '@/services/game-service';
import { MultiSelect } from '@/components/ui/multi-select';
import type { HouseholdPlayer } from '@/services/player-service';

const tournamentSchema = z.object({
  name: z.string().min(3, 'Tournament name must be at least 3 characters long'),
  gameIds: z.array(z.string()).min(1, 'Please select at least one game'),
  playerIds: z.array(z.string()).min(2, 'Please select at least two players'),
});

type TournamentFormValues = z.infer<typeof tournamentSchema>;

interface CreateTournamentDialogProps {
  games: Game[];
  allPlayers: HouseholdPlayer[];
}

export function CreateTournamentDialog({ games, allPlayers }: CreateTournamentDialogProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const form = useForm<TournamentFormValues>({
    resolver: zodResolver(tournamentSchema),
    defaultValues: {
      name: '',
      gameIds: [],
      playerIds: [],
    },
  });

  const onSubmit = async (data: TournamentFormValues) => {
    setIsSubmitting(true);
    try {
      const tournamentData: AddTournamentData = {
        name: data.name,
        gameIds: data.gameIds,
        playerIds: data.playerIds,
        playerNames: data.playerIds.map((id) => allPlayers.find((player) => player.id === id)?.displayName ?? "Player"),
        status: 'Active',
      };
      await addTournament(tournamentData);
      toast({
        title: 'Tournament Created!',
        description: `${data.name} has been successfully created.`,
      });
      form.reset();
      setOpen(false);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error Creating Tournament',
        description: 'There was a problem creating the tournament. Please try again.',
      });
      console.error('Error creating tournament:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const gameOptions = games.map(game => ({ value: game.id, label: game.name }));
  const playerOptions = allPlayers.map(player => ({ value: player.id, label: player.displayName }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Create Tournament</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create a New Tournament</DialogTitle>
          <DialogDescription>
            Set up a new tournament to track stats for a series of games.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tournament Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Summer Championship" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="gameIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Games</FormLabel>
                  <MultiSelect
                    placeholder="Select games..."
                    options={gameOptions}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="playerIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Players</FormLabel>
                  <MultiSelect
                    placeholder="Select players..."
                    options={playerOptions}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create Tournament'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
