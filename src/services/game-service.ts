
import { db } from "@/lib/firebase";
import { collection, addDoc, getDocs, doc, updateDoc, DocumentData, QueryDocumentSnapshot, Timestamp, query, orderBy, getDoc, deleteDoc } from "firebase/firestore";

export interface AddGameData {
  name: string;
  gameMechanic: string;
  minPlayers: number;
  maxPlayers: number;
  minTime: number;
  maxTime: number;
  isFavorite: boolean;
  boxColor: string;
}

export interface Game extends AddGameData {
    id: string;
    createdAt?: string;
    updatedAt?: string;
}

// Helper to convert Firestore data and handle Timestamps
const fromFirestore = (doc: QueryDocumentSnapshot<DocumentData> | DocumentData): Game => {
    const data = doc.data();
    const game: any = {
        id: doc.id,
        name: data.name,
        gameMechanic: data.gameMechanic,
        minPlayers: data.minPlayers,
        maxPlayers: data.maxPlayers,
        minTime: data.minTime,
        maxTime: data.maxTime,
        isFavorite: data.isFavorite,
        boxColor: data.boxColor || '',
    };

    if (data.createdAt && data.createdAt instanceof Timestamp) {
        game.createdAt = data.createdAt.toDate().toISOString();
    }
    if (data.updatedAt && data.updatedAt instanceof Timestamp) {
        game.updatedAt = data.updatedAt.toDate().toISOString();
    }

    return game as Game;
}


export async function addGame(gameData: AddGameData): Promise<string> {
    try {
        const docRef = await addDoc(collection(db, "games"), {
            ...gameData,
            createdAt: Timestamp.now(),
        });
        return docRef.id;
    } catch (e) {
        console.error("Error adding document: ", e);
        throw new Error("Could not add game to the database.");
    }
}

export async function getGames(): Promise<Game[]> {
    try {
        const q = query(collection(db, "games"), orderBy("name"));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(fromFirestore);
    } catch (e) {
        console.error("Error getting documents: ", e);
        throw new Error("Could not retrieve games from the database.");
    }
}

export async function getGameById(id: string): Promise<Game | null> {
    try {
        const docRef = doc(db, "games", id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return fromFirestore(docSnap);
        } else {
            return null;
        }
    } catch (e) {
        console.error("Error getting document: ", e);
        throw new Error("Could not retrieve game from the database.");
    }
}


export async function updateGame(id: string, gameData: Partial<AddGameData>): Promise<void> {
    try {
        const gameRef = doc(db, "games", id);
        await updateDoc(gameRef, {
            ...gameData,
            updatedAt: Timestamp.now(),
        });
    } catch (e) {
        console.error("Error updating document: ", e);
        throw new Error("Could not update game in the database.");
    }
}

export async function deleteGame(id: string): Promise<void> {
    try {
        // Here you might also want to delete associated play sessions
        // For now, we'll just delete the game itself.
        const gameRef = doc(db, "games", id);
        await deleteDoc(gameRef);
    } catch (e) {
        console.error("Error deleting document: ", e);
        throw new Error("Could not delete game from the database.");
    }
}
