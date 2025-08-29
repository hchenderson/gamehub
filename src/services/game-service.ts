import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, doc, updateDoc, DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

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

export async function updateGame(id: string, gameData: Partial<AddGameData>): Promise<void> {
    try {
        const gameRef = doc(db, "games", id);
        await updateDoc(gameRef, {
            ...gameData,
            updatedAt: new Date(),
        });
    } catch (e) {
        console.error("Error updating document: ", e);
        throw new Error("Could not update game in the database.");
    }
}
