import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

export interface AddGameData {
  name: string;
  gameMechanic: string;
  minPlayers: number;
  maxPlayers: number;
  minTime: number;
  maxTime: number;
  isFavorite: boolean;
}

export interface Game extends AddGameData {
    id: string;
}

export async function addGame(gameData: AddGameData): Promise<string> {
    try {
        const docRef = await addDoc(collection(db, "games"), {
            ...gameData,
            createdAt: new Date(),
        });
        return docRef.id;
    } catch (e) {
        console.error("Error adding document: ", e);
        throw new Error("Could not add game to the database.");
    }
}

export async function getGames(): Promise<Game[]> {
    try {
        const querySnapshot = await getDocs(collection(db, "games"));
        return querySnapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
            id: doc.id,
            ...(doc.data() as AddGameData),
        })) as Game[];
    } catch (e) {
        console.error("Error getting documents: ", e);
        throw new Error("Could not retrieve games from the database.");
    }
}
