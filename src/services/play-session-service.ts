
import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, query, where, orderBy, Timestamp, DocumentData, QueryDocumentSnapshot, doc, updateDoc } from "firebase/firestore";

interface Player {
  name: string;
  score: number;
  isWinner: boolean;
}

export interface AddPlaySessionData {
  gameId: string;
  playTime: number;
  players: Player[];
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
    } catch (e) {
        console.error("Error updating document: ", e);
        throw new Error("Could not update play session in the database.");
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
