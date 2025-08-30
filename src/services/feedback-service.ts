
import { db } from "@/lib/firebase";
import { collection, addDoc, Timestamp } from "firebase/firestore";

export async function addFeedback(message: string): Promise<string> {
    try {
        const docRef = await addDoc(collection(db, "feedback"), {
            message,
            submittedAt: Timestamp.now(),
        });
        return docRef.id;
    } catch (e) {
        console.error("Error adding document: ", e);
        throw new Error("Could not add feedback to the database.");
    }
}
