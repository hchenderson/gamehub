"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { feedbackInputSchema } from "@/schemas/domain";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireHousehold } from "@/server/auth";

export interface Feedback {
  id: string;
  message: string;
  category: "bug" | "idea" | "other";
  status: "new" | "reviewed" | "closed";
  submittedAt: string;
}

export async function addFeedback(message: string, category: "bug" | "idea" | "other" = "other"): Promise<string> {
  const context = await requireHousehold();
  const parsed = feedbackInputSchema.parse({ message, category });
  const db = getAdminDb();
  const reference = db.collection("feedback").doc();
  const limiter = db.collection("rateLimits").doc(`feedback_${context.user.uid}`);
  await db.runTransaction(async (transaction) => {
    const current = await transaction.get(limiter);
    const lastSubmittedAt = current.get("lastSubmittedAt") as Timestamp | undefined;
    if (lastSubmittedAt && Date.now() - lastSubmittedAt.toMillis() < 30_000) {
      throw new Error("Please wait a moment before submitting more feedback.");
    }
    transaction.set(limiter, { lastSubmittedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.create(reference, {
      ...parsed,
      status: "new",
      userId: context.user.uid,
      householdId: context.householdId,
      submittedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/feedback");
  return reference.id;
}

export async function getFeedback(): Promise<Feedback[]> {
  const context = await requireHousehold();
  const snapshot = await getAdminDb().collection("feedback")
    .where("userId", "==", context.user.uid)
    .orderBy("submittedAt", "desc")
    .limit(50)
    .get();
  return snapshot.docs.map((document) => ({
    id: document.id,
    message: String(document.get("message")),
    category: document.get("category") as Feedback["category"],
    status: document.get("status") as Feedback["status"],
    submittedAt: document.get("submittedAt") instanceof Timestamp ? document.get("submittedAt").toDate().toISOString() : new Date(0).toISOString(),
  }));
}
