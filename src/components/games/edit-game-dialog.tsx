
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { type Game } from '@/services/game-service';
import { addOrUpdateGameAction } from '@/app/games/actions';
import { DeleteGameDialog } from '@/components/games/delete-game-dialog';
import { useRouter } from 'next/navigation';

const editGameSchema = z.object({
  name: z.string().min(1, 'Game name is required'),
  gameMechanic: z.string().min(1, 'Game mechanic is required'),
  boxColor: z.string().max(60, 'Box color is too long'),
  minPlayers: z.coerce.number().min(1, 'Must have at least 1 player'),
  maxPlayers: z.coerce.number().min(1, 'Must have at least 1 player'),
  minTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  maxTime: z.coerce.number().min(1, 'Playtime must be at least 1 minute'),
  isFavorite: z.boolean().default(false),
}).refine((data) => data.maxPlayers >= data.minPlayers, {
    message: "Max players must be greater than or equal to min players",
    path: ["maxPlayers"],
});

type EditGameFormValues = z.infer<typeof editGameSchema>;

interface EditGameDialogProps {
  game: Game;
}

export function EditGameDialog({ game }: EditGameDialogProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const form = useForm<EditGameFormValues>({
    resolver: zodResolver(editGameSchema),
    defaultValues: {
      name: game.name,
      gameMechanic: game.gameMechanic,
      boxColor: game.boxColor,
      minPlayers: game.minPlayers,
      maxPlayers: game.maxPlayers,
      minTime: game.minTime,
      maxTime: game.maxTime,
      isFavorite: game.isFavorite,
    },
  });

  const onSubmit = async (data: EditGameFormValues) => {
    setIsSubmitting(true);
    try {
      await addOrUpdateGameAction(data, game.id);
      toast({
        title: 'Game Updated!',
        description: `${data.name} has been updated.`,
      });
      setOpen(false);
      router.refresh();
    } catch (error) {
       toast({
        variant: "destructive",
        title: 'Error Updating Game',
        description: 'There was a problem saving your changes. Please try again.',
      });
      console.error("Error updating game: ", error);
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">Edit</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Game</DialogTitle>
          <DialogDescription>
            Update the details of your game.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Game Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Catan" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="gameMechanic"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Game Mechanic</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Deck-building" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="boxColor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Box Color</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Blue" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="minPlayers"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Min Players</FormLabel>
                        <FormControl>
                            <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="maxPlayers"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Max Players</FormLabel>
                        <FormControl>
                            <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="minTime"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Min Time (mins)</FormLabel>
                        <FormControl>
                            <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="maxTime"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Max Time (mins)</FormLabel>
                        <FormControl>
                            <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
            <FormField
              control={form.control}
              name="isFavorite"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                    <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                    <FormLabel>
                        Mark as Favorite
                    </FormLabel>
                    <FormDescription>
                        This game will show up in your favorites list.
                    </FormDescription>
                    </div>
                </FormItem>
              )}
            />

            <DialogFooter className="justify-between">
              {game.canArchive ? <DeleteGameDialog game={game} onClose={() => setOpen(false)} /> : <span />}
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
