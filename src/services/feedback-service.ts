
import { db } from "@/lib/firebase";
import { collection, addDoc, Timestamp, getDocs, query, orderBy, DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

export interface Feedback {
    id: string;
    message: string;
    submittedAt: Timestamp;
}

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


export async function getFeedback(): Promise<Feedback[]> {
    try {
        const q = query(collection(db, "feedback"), orderBy("submittedAt", "desc"));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
            id: doc.id,
            ...(doc.data() as Omit<Feedback, 'id'>),
        })) as Feedback[];
    } catch (e) {
        console.error("Error getting documents: ", e);
        throw new Error("Could not retrieve feedback from the database.");
    }
}
