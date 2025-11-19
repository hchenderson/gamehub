
'use server';

import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, query, orderBy, Timestamp, DocumentData, QueryDocumentSnapshot, where, doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { revalidatePath } from "next/cache";

export interface AddTournamentData {
  name: string;
  gameIds: string[];
  playerNames: string[];
  status: 'Active' | 'Completed';
}

export interface TournamentFromServer extends AddTournamentData {
    id: string;
    createdAt: Timestamp;
}

export interface Tournament extends AddTournamentData {
    id: string;
    createdAt: string; // ISO string
}

const fromFirestore = (doc: QueryDocumentSnapshot<DocumentData> | DocumentData): Tournament => {
    const data = doc.data();
    return {
        id: doc.id,
        name: data.name,
        gameIds: data.gameIds || [],
        playerNames: data.playerNames || [],
        status: data.status,
        createdAt: (data.createdAt as Timestamp).toDate().toISOString(),
    } as Tournament;
}

export async function addTournament(tournamentData: AddTournamentData): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, "tournaments"), {
        ...tournamentData,
        createdAt: Timestamp.now(),
    });
    revalidatePath('/tournaments');
    revalidatePath('/tournaments', 'layout');
    return docRef.id;
  } catch (e) {
    console.error("Error adding tournament: ", e);
    throw new Error("Could not add tournament to the database.");
  }
}

export async function updateTournament(id: string, data: Partial<AddTournamentData>): Promise<void> {
    try {
        const tournamentRef = doc(db, "tournaments", id);
        await updateDoc(tournamentRef, data);
        revalidatePath(`/tournaments/${id}`);
        revalidatePath('/tournaments');
    } catch (e) {
        console.error("Error updating tournament: ", e);
        throw new Error("Could not update tournament in the database.");
    }
}

export async function deleteTournament(id: string): Promise<void> {
    try {
        const tournamentRef = doc(db, "tournaments", id);
        await deleteDoc(tournamentRef);
    } catch (e) {
        console.error("Error deleting document: ", e);
        throw new Error("Could not delete tournament from the database.");
    }
}


export async function getTournaments(): Promise<Tournament[]> {
    try {
        const q = query(collection(db, "tournaments"), orderBy("createdAt", "desc"));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(fromFirestore);
    } catch (e) {
        console.error("Error getting tournaments: ", e);
        throw new Error("Could not retrieve tournaments from the database.");
    }
}

export async function getActiveTournaments(): Promise<Tournament[]> {
    try {
        const q = query(
            collection(db, "tournaments"),
            where("status", "==", "Active"),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(fromFirestore);
    } catch (e) {
        console.error("Error getting active tournaments: ", e);
        throw new Error("Could not retrieve active tournaments from the database.");
    }
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
    try {
        const docRef = doc(db, "tournaments", id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return fromFirestore(docSnap);
        }
        return null;
    } catch (e) {
        console.error("Error getting tournament by ID: ", e);
        throw new Error("Could not retrieve tournament from the database.");
    }
}

export async function completeTournamentAction(tournamentId: string) {
    try {
        await updateTournament(tournamentId, { status: 'Completed' });
    } catch (error) {
        console.error('Error completing tournament:', error);
        throw new Error('Failed to complete tournament. Please try again.');
    }
}

export async function editTournamentAction(tournamentId: string, data: Omit<AddTournamentData, 'status'>) {
    try {
        await updateTournament(tournamentId, data);
    } catch (error) {
        console.error('Error editing tournament:', error);
        throw new Error('Failed to edit tournament. Please try again.');
    }
}

export async function deleteTournamentAction(tournamentId: string) {
    try {
        await deleteTournament(tournamentId);
        revalidatePath('/tournaments');
        revalidatePath('/');
    } catch (error) {
        console.error('Error in deleteTournamentAction:', error);
        throw new Error('Failed to delete tournament. Please try again.');
    }
}
