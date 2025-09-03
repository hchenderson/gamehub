
'use server';

import { revalidatePath } from 'next/cache';
import { addGame, updateGame, deleteGame, type AddGameData } from '@/services/game-service';

/**
 * Server action to add or update a game.
 * If a gameId is provided, it updates the existing game.
 * Otherwise, it adds a new game.
 * After the operation, it revalidates relevant paths to update the cache.
 */
export async function addOrUpdateGameAction(data: AddGameData, gameId?: string) {
  try {
    if (gameId) {
      await updateGame(gameId, data);
    } else {
      await addGame(data);
    }
    // Revalidate paths to ensure the UI is updated with the latest data.
    revalidatePath('/games');
    if (gameId) {
      revalidatePath(`/games/${gameId}`);
    }
    revalidatePath('/'); // For dashboard stats
    revalidatePath('/players'); // Player stats might be affected
  } catch (error) {
    console.error('Error in addOrUpdateGameAction:', error);
    // In a real app, you'd want more robust error handling here.
    throw new Error('Failed to save game data. Please try again.');
  }
}

/**
 * Server action to delete a game.
 * It also revalidates paths to update the UI.
 */
export async function deleteGameAction(gameId: string) {
    try {
        await deleteGame(gameId);
        revalidatePath('/games');
        revalidatePath('/');
        revalidatePath('/players');
    } catch (error) {
        console.error('Error in deleteGameAction:', error);
        throw new Error('Failed to delete game. Please try again.');
    }
}
