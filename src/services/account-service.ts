"use server";

import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { profileUpdateSchema } from "@/schemas/domain";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { requireRecentUser, requireUser, SESSION_COOKIE, ACTIVE_HOUSEHOLD_COOKIE } from "@/server/auth";
import { recordActivity } from "@/server/activity";

export interface AccountData {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  providers: string[];
  createdAt: string;
  lastSignInAt: string;
}

export async function getAccountData(): Promise<AccountData> {
  const user = await requireUser();
  const account = await getAdminAuth().getUser(user.uid);
  const profile = await getAdminDb().collection("users").doc(user.uid).get();
  return {
    uid: account.uid,
    displayName: String(profile.get("displayName") ?? account.displayName ?? "Member"),
    email: account.email ?? "",
    photoURL: String(profile.get("photoURL") ?? account.photoURL ?? ""),
    providers: account.providerData.map((provider) => provider.providerId),
    createdAt: account.metadata.creationTime ?? "",
    lastSignInAt: account.metadata.lastSignInTime ?? "",
  };
}

export async function updateProfileAction(input: { displayName: string; photoURL?: string }) {
  const user = await requireUser();
  const parsed = profileUpdateSchema.parse(input);
  const db = getAdminDb();
  const memberships = await db.collection("users").doc(user.uid).collection("memberships").get();
  const batch = db.batch();
  const now = FieldValue.serverTimestamp();
  batch.set(db.collection("users").doc(user.uid), { displayName: parsed.displayName, photoURL: parsed.photoURL || null, updatedAt: now }, { merge: true });
  for (const membership of memberships.docs) {
    batch.set(db.collection("households").doc(membership.id).collection("members").doc(user.uid), { displayName: parsed.displayName, updatedAt: now }, { merge: true });
  }
  await batch.commit();
  await getAdminAuth().updateUser(user.uid, { displayName: parsed.displayName, photoURL: parsed.photoURL || null });
  revalidatePath("/", "layout");
}

async function deleteInChunks(references: FirebaseFirestore.DocumentReference[]) {
  const db = getAdminDb();
  for (let index = 0; index < references.length; index += 400) {
    const batch = db.batch();
    references.slice(index, index + 400).forEach((reference) => batch.delete(reference));
    await batch.commit();
  }
}

export async function deleteAccountAction(confirmation: string) {
  const user = await requireRecentUser();
  if (confirmation !== "DELETE") throw new Error("Enter DELETE exactly to confirm account deletion.");
  const db = getAdminDb();
  const userRef = db.collection("users").doc(user.uid);
  const memberships = await userRef.collection("memberships").get();
  const owned = memberships.docs.filter((membership) => membership.get("role") === "owner" && !membership.get("archivedAt"));
  if (owned.length) throw new Error("Transfer or archive every household you own before deleting your account.");

  for (const membership of memberships.docs) {
    const householdId = membership.id;
    const household = db.collection("households").doc(householdId);
    const playerSnapshot = await household.collection("players").where("linkedUserId", "==", user.uid).get();
    const batch = db.batch();
    batch.delete(household.collection("members").doc(user.uid));
    playerSnapshot.docs.forEach((player) => batch.update(player.ref, { linkedUserId: null, unlinkedAt: FieldValue.serverTimestamp(), unlinkedReason: "account-deleted" }));
    await batch.commit();
    await recordActivity({ householdId, actorId: user.uid, actorName: "Former member", type: "account.deleted", summary: "deleted their account and left the household", targetType: "member", targetId: user.uid });
  }

  const [notifications, tokens] = await Promise.all([userRef.collection("notifications").get(), userRef.collection("pushTokens").get()]);
  await deleteInChunks([...memberships.docs, ...notifications.docs, ...tokens.docs].map((document) => document.ref));
  await userRef.set({
    displayName: "Deleted user",
    email: "",
    photoURL: null,
    deletedAt: FieldValue.serverTimestamp(),
    deletedUserIdHash: createHash("sha256").update(user.uid).digest("base64url"),
  }, { merge: false });
  await getAdminAuth().deleteUser(user.uid);
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(ACTIVE_HOUSEHOLD_COOKIE);
  redirect("/login?deleted=1");
}
