"use server";

import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { notificationPreferencesSchema, type NotificationPreferences } from "@/schemas/domain";
import { requireHousehold, requireUser } from "@/server/auth";
import { activityTimestamp } from "@/server/activity";
import { getAdminDb } from "@/lib/firebase/admin";
import { householdCollection } from "@/server/paths";

export interface ActivityItem { id: string; actorName: string; type: string; summary: string; createdAt: string }
export interface NotificationItem { id: string; title: string; body: string; href: string; type: string; readAt?: string; createdAt: string }

export async function getActivityCenterData() {
  const context = await requireHousehold();
  const db = getAdminDb();
  const [activity, notifications, user] = await Promise.all([
    householdCollection(context.householdId, "activity").orderBy("createdAt", "desc").limit(100).get(),
    db.collection("users").doc(context.user.uid).collection("notifications").orderBy("createdAt", "desc").limit(100).get(),
    db.collection("users").doc(context.user.uid).get(),
  ]);
  return {
    activity: activity.docs.map((document) => ({ id: document.id, actorName: String(document.get("actorName") ?? "Member"), type: String(document.get("type") ?? "activity"), summary: String(document.get("summary") ?? "updated GameHub"), createdAt: activityTimestamp(document.get("createdAt")) } satisfies ActivityItem)),
    notifications: notifications.docs.map((document) => ({ id: document.id, title: String(document.get("title") ?? "GameHub"), body: String(document.get("body") ?? ""), href: String(document.get("href") ?? "/activity"), type: String(document.get("type") ?? "activity"), readAt: document.get("readAt") ? activityTimestamp(document.get("readAt")) : undefined, createdAt: activityTimestamp(document.get("createdAt")) } satisfies NotificationItem)),
    preferences: notificationPreferencesSchema.parse(user.get("notificationPreferences") ?? {}),
    channelAvailability: {
      email: process.env.EMAIL_NOTIFICATIONS_ENABLED === "true",
      push: Boolean(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY),
    },
  };
}

export async function markNotificationReadAction(notificationId: string) {
  const user = await requireUser();
  await getAdminDb().collection("users").doc(user.uid).collection("notifications").doc(notificationId).set({ readAt: FieldValue.serverTimestamp() }, { merge: true });
  revalidatePath("/activity");
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  const notifications = getAdminDb().collection("users").doc(user.uid).collection("notifications");
  while (true) {
    const snapshot = await notifications.where("readAt", "==", null).limit(400).get();
    if (snapshot.empty) break;
    const batch = getAdminDb().batch();
    snapshot.docs.forEach((document) => batch.update(document.ref, { readAt: FieldValue.serverTimestamp() }));
    await batch.commit();
    if (snapshot.size < 400) break;
  }
  revalidatePath("/activity");
}

export async function updateNotificationPreferencesAction(input: NotificationPreferences) {
  const user = await requireUser();
  const parsed = notificationPreferencesSchema.parse(input);
  await getAdminDb().collection("users").doc(user.uid).set({
    notificationPreferences: {
      ...parsed,
      email: process.env.EMAIL_NOTIFICATIONS_ENABLED === "true" && parsed.email,
      push: Boolean(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) && parsed.push,
      activityDigest: false,
    },
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  revalidatePath("/activity");
}

export async function registerPushTokenAction(token: string) {
  const user = await requireUser();
  const normalized = token.trim();
  if (normalized.length < 20 || normalized.length > 4_096) throw new Error("Invalid push token.");
  const id = createHash("sha256").update(normalized).digest("base64url");
  await getAdminDb().collection("users").doc(user.uid).collection("pushTokens").doc(id).set({ token: normalized, active: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}
