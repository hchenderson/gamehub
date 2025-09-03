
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
import { deletePlaySessionAction } from '@/services/play-session-service';
import { Trash2 } from 'lucide-react';

interface DeleteSessionDialogProps {
  sessionId: string;
  onClose: () => void;
}

export function DeleteSessionDialog({ sessionId, onClose }: DeleteSessionDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deletePlaySessionAction(sessionId);
      toast({
        title: 'Session Deleted',
        description: 'The play session has been removed from your history.',
      });
      onClose(); // Close the parent Edit dialog
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error Deleting Session',
        description: 'There was a problem deleting the session. Please try again.',
      });
      console.error('Error deleting session:', error);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="mr-auto">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete Session
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this play session from your history.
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
