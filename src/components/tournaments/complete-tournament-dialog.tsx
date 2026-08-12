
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
import { completeTournamentAction } from '@/services/tournament-service';
import { Trophy } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface CompleteTournamentDialogProps {
  tournamentId: string;
}

export function CompleteTournamentDialog({ tournamentId }: CompleteTournamentDialogProps) {
  const [isCompleting, setIsCompleting] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const handleComplete = async () => {
    setIsCompleting(true);
    try {
      await completeTournamentAction(tournamentId);
      toast({
        title: 'Tournament Completed!',
        description: 'The tournament has been marked as completed and a champion has been crowned.',
      });
      router.refresh();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error Completing Tournament',
        description: 'There was a problem completing the tournament. Please try again.',
      });
      console.error('Error completing tournament:', error);
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline">
          <Trophy className="mr-2 h-4 w-4" />
          Complete Tournament
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you sure you want to end this tournament?</AlertDialogTitle>
          <AlertDialogDescription>
            This will mark the tournament as completed. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleComplete} disabled={isCompleting}>
            {isCompleting ? 'Completing...' : 'Yes, Complete It'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
