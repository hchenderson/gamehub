
import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, query, where, orderBy, Timestamp, DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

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

export interface PlaySession extends AddPlaySessionData {
    id: string;
    playedAt: Timestamp;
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
        const q = query(
            collection(db, "playSessions"), 
            where("gameId", "==", gameId),
            orderBy("playedAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
            id: doc.id,
            ...(doc.data() as Omit<PlaySession, 'id'>),
        })) as PlaySession[];
    } catch (e) {
        console.error("Error getting documents by game ID: ", e);
        throw new Error("Could not retrieve play sessions for the specified game.");
    }
}
