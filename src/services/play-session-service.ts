import { db } from "@/lib/firebase";
import { collection, addDoc } from "firebase/firestore";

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

export async function addPlaySession(sessionData: AddPlaySessionData): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, "playSessions"), {
        ...sessionData,
        playedAt: new Date(),
    });
    return docRef.id;
  } catch (e) {
    console.error("Error adding document: ", e);
    throw new Error("Could not add play session to the database.");
  }
}
