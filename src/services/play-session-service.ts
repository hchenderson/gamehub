
'use server';

import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, query, where, orderBy, Timestamp, DocumentData, QueryDocumentSnapshot, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { revalidatePath } from "next/cache";
import { getGames } from "./game-service";
import { getActiveTournaments } from "./tournament-service";

interface Player {
  name: string;
  score: number;
  isWinner: boolean;
}

export interface AddPlaySessionData {
  gameId: string;
  playTime: number;
  players: Player[];
  tournamentId?: string;
}

export interface UpdatePlaySessionData extends AddPlaySessionData {
    playedAt: Timestamp;
}


export interface PlaySession extends AddPlaySessionData {
    id: string;
    playedAt: Timestamp;
    updatedAt?: Timestamp;
}

export async function addPlaySession(sessionData: AddPlaySessionData): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, "playSessions"), {
        ...sessionData,
        playedAt: Timestamp.now(),
    });
    revalidatePath('/', 'layout');
    return docRef.id;
  } catch (e) {
    console.error("Error adding document: ", e);
    throw new Error("Could not add play session to the database.");
  }
}

export async function updatePlaySession(id: string, sessionData: Partial<UpdatePlaySessionData>): Promise<void> {
    try {
        const sessionRef = doc(db, "playSessions", id);
        await updateDoc(sessionRef, {
            ...sessionData,
            updatedAt: Timestamp.now(),
        });
        revalidatePath('/', 'layout');
    } catch (e) {
        console.error("Error updating document: ", e);
        throw new Error("Could not update play session in the database.");
    }
}

export async function deletePlaySession(id: string): Promise<void> {
    try {
        const sessionRef = doc(db, "playSessions", id);
        await deleteDoc(sessionRef);
    } catch (e) {
        console.error("Error deleting document: ", e);
        throw new Error("Could not delete play session from the database.");
    }
}

export async function deletePlaySessionAction(sessionId: string) {
    try {
        await deletePlaySession(sessionId);
        revalidatePath('/', 'layout'); // Revalidate all paths
    } catch (error) {
        console.error('Error in deletePlaySessionAction:', error);
        throw new Error('Failed to delete session. Please try again.');
    }
}


export async function getPlaySessions(): Promise<PlaySession[]> {
    try {
        const q = query(collection(db, "playSessions"), orderBy("playedAt", "desc"));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
            id: doc.id,
            ...(doc.data() as Omit<PlaySession, 'id'>),
        })) as PlaySession[];
    } catch (e) {
        console.error("Error getting documents: ", e);
        throw new Error("Could not retrieve play sessions from the database.");
    }
}

export async function getPlaySessionsByGameId(gameId: string): Promise<PlaySession[]> {
    try {
        // Fetch all sessions and filter client-side to avoid composite index requirement.
        const allSessions = await getPlaySessions();
        const gameSessions = allSessions.filter(session => session.gameId === gameId);
        return gameSessions;
    } catch (e) {
        console.error("Error getting documents by game ID: ", e);
        throw new Error("Could not retrieve play sessions for the specified game.");
    }
}

export async function getPlaySessionsByTournamentId(tournamentId: string): Promise<PlaySession[]> {
    try {
        const q = query(collection(db, "playSessions"), where("tournamentId", "==", tournamentId), orderBy("playedAt", "desc"));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
            id: doc.id,
            ...(doc.data() as Omit<PlaySession, 'id'>),
        })) as PlaySession[];
    } catch (e) {
        console.error("Error getting documents by tournament ID: ", e);
        throw new Error("Could not retrieve play sessions for the specified tournament.");
    }
}


export async function getGamesAndTournamentsForSession() {
    try {
        const [games, tournaments] = await Promise.all([
            getGames(),
            getActiveTournaments()
        ]);
        return { games, tournaments };
    } catch (error) {
        console.error('Error fetching games and tournaments for session form', error);
        throw new Error('Failed to fetch data for session form.');
    }
}
