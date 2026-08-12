
"use client";

import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { deleteGameAction } from '@/app/games/actions';
import { type Game } from '@/services/game-service';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface DeleteGameDialogProps {
  game: Game;
  onClose: () => void;
}

export function DeleteGameDialog({ game, onClose }: DeleteGameDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteGameAction(game.id);
      toast({
        title: 'Game Deleted',
        description: `${game.name} has been removed from your collection.`,
      });
      onClose(); // Close the parent Edit dialog
      router.refresh();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error Deleting Game',
        description: 'There was a problem deleting your game. Please try again.',
      });
      console.error('Error deleting game:', error);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="mr-auto">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the game from the active library. Existing play history
            is preserved for household records.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? 'Deleting...' : 'Continue'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
