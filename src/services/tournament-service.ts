
'use server';

import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, query, orderBy, Timestamp, DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { revalidatePath } from "next/cache";

export interface AddTournamentData {
  name: string;
  gameIds: string[];
  playerNames: string[];
  status: 'Active' | 'Completed';
}

export interface Tournament extends AddTournamentData {
    id: string;
    createdAt: Timestamp;
}

const fromFirestore = (doc: QueryDocumentSnapshot<DocumentData>): Tournament => {
    const data = doc.data();
    return {
        id: doc.id,
        name: data.name,
        gameIds: data.gameIds || [],
        playerNames: data.playerNames || [],
        status: data.status,
        createdAt: data.createdAt,
    } as Tournament;
}

export async function addTournament(tournamentData: AddTournamentData): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, "tournaments"), {
        ...tournamentData,
        createdAt: Timestamp.now(),
    });
    revalidatePath('/tournaments');
    return docRef.id;
  } catch (e) {
    console.error("Error adding tournament: ", e);
    throw new Error("Could not add tournament to the database.");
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
