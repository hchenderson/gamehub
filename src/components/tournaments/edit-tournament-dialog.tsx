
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
import { editTournamentAction, type Tournament } from '@/services/tournament-service';
import { Game } from '@/services/game-service';
import { MultiSelect } from '@/components/ui/multi-select';
import { Pencil } from 'lucide-react';
import { DeleteTournamentDialog } from './delete-tournament-dialog';
import { useRouter } from 'next/navigation';
import type { HouseholdPlayer } from '@/services/player-service';

const tournamentSchema = z.object({
  name: z.string().min(3, 'Tournament name must be at least 3 characters long'),
  gameIds: z.array(z.string()).min(1, 'Please select at least one game'),
  playerIds: z.array(z.string()).min(2, 'Please select at least two players'),
});

type TournamentFormValues = z.infer<typeof tournamentSchema>;

interface EditTournamentDialogProps {
  tournament: Tournament;
  allGames: Game[];
  allPlayers: HouseholdPlayer[];
}

export function EditTournamentDialog({ tournament, allGames, allPlayers }: EditTournamentDialogProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const form = useForm<TournamentFormValues>({
    resolver: zodResolver(tournamentSchema),
    defaultValues: {
      name: tournament.name,
      gameIds: tournament.gameIds,
      playerIds: tournament.playerIds,
    },
  });

  const onSubmit = async (data: TournamentFormValues) => {
    setIsSubmitting(true);
    try {
      await editTournamentAction(tournament.id, {
        name: data.name,
        gameIds: data.gameIds,
        playerIds: data.playerIds,
        playerNames: data.playerIds.map((id) => allPlayers.find((player) => player.id === id)?.displayName ?? "Player"),
        format: tournament.format,
        winPoints: tournament.winPoints,
        drawPoints: tournament.drawPoints,
        lossPoints: tournament.lossPoints,
      });
      toast({
        title: 'Tournament Updated!',
        description: `${data.name} has been successfully updated.`,
      });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error Updating Tournament',
        description: 'There was a problem updating the tournament. Please try again.',
      });
      console.error('Error updating tournament:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const onDialogClose = () => {
    setOpen(false);
    router.push('/tournaments');
  }

  const gameOptions = allGames.map(game => ({ value: game.id, label: game.name }));
  const playerOptions = allPlayers.map(player => ({ value: player.id, label: player.displayName }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
            <Pencil className="mr-2 h-4 w-4" />
            Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Tournament</DialogTitle>
          <DialogDescription>
            Update the details for your tournament.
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
            <DialogFooter className="justify-between">
              <DeleteTournamentDialog tournament={tournament} onClose={onDialogClose} />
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
