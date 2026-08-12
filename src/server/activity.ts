import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { getAdminDb } from "@/lib/firebase/admin";

export interface ActivityInput {
  householdId: string;
  actorId: string;
  actorName: string;
  type: string;
  summary: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  notifyUserIds?: string[];
  href?: string;
}

export async function recordActivity(input: ActivityInput) {
  const db = getAdminDb();
  const activity = db.collection("households").doc(input.householdId).collection("activity").doc();
  const batch = db.batch();
  const createdAt = FieldValue.serverTimestamp();
  batch.create(activity, {
    actorId: input.actorId,
    actorName: input.actorName,
    type: input.type,
    summary: input.summary,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    metadata: input.metadata ?? {},
    createdAt,
  });

  const recipients = [...new Set(input.notifyUserIds ?? [])].filter((userId) => userId !== input.actorId).slice(0, 100);
  const recipientUsers = recipients.length ? await db.getAll(...recipients.map((userId) => db.collection("users").doc(userId))) : [];
  const categoryEnabled = (preferences: Record<string, boolean> | undefined) => {
    if (input.type.startsWith("invite.")) return preferences?.invitations !== false;
    if (input.type.startsWith("gameNight.")) return preferences?.gameNights !== false;
    return true;
  };
  for (const user of recipientUsers) {
    if (!user.exists) continue;
    const preferences = user.get("notificationPreferences") as Record<string, boolean> | undefined;
    if (preferences?.inApp === false || !categoryEnabled(preferences)) continue;
    const userId = user.id;
    const notification = db.collection("users").doc(userId).collection("notifications").doc();
    batch.create(notification, {
      householdId: input.householdId,
      activityId: activity.id,
      type: input.type,
      title: input.actorName,
      body: input.summary,
      href: input.href ?? "/activity",
      readAt: null,
      createdAt,
    });
  }
  await batch.commit();

  await deliverOptionalChannels(recipientUsers.filter((user) => categoryEnabled(user.get("notificationPreferences"))), {
    title: input.actorName,
    body: input.summary,
    href: input.href ?? "/activity",
  });
}

async function deliverOptionalChannels(
  userDocs: FirebaseFirestore.DocumentSnapshot[],
  payload: { title: string; body: string; href: string },
) {
  if (!userDocs.length) return;
  const db = getAdminDb();
  const tokens = new Map<string, FirebaseFirestore.DocumentReference>();
  const mailWrites: Promise<FirebaseFirestore.DocumentReference>[] = [];

  for (const user of userDocs) {
    if (!user.exists) continue;
    const preferences = user.get("notificationPreferences") as Record<string, boolean> | undefined;
    if (preferences?.push) {
      const tokenSnapshot = await user.ref.collection("pushTokens").where("active", "==", true).limit(10).get();
      tokenSnapshot.docs.forEach((document) => tokens.set(String(document.get("token")), document.ref));
    }
    if (process.env.EMAIL_NOTIFICATIONS_ENABLED === "true" && preferences?.email && user.get("email")) {
      mailWrites.push(db.collection("mail").add({
        to: [String(user.get("email"))],
        message: {
          subject: `GameHub: ${payload.title}`,
          text: `${payload.body}\n\nOpen GameHub: ${new URL(payload.href, process.env.APP_URL ?? "https://gamehub--boardgame-hub-5jemd.us-central1.hosted.app").toString()}`,
        },
        createdAt: FieldValue.serverTimestamp(),
        source: "gamehub-notification",
      }));
    }
  }

  await Promise.allSettled(mailWrites);
  if (!tokens.size) return;
  try {
    const tokenEntries = [...tokens.entries()].slice(0, 500);
    const response = await getMessaging().sendEachForMulticast({
      tokens: tokenEntries.map(([token]) => token),
      notification: { title: payload.title, body: payload.body },
      webpush: { fcmOptions: { link: new URL(payload.href, process.env.APP_URL ?? "https://gamehub--boardgame-hub-5jemd.us-central1.hosted.app").toString() } },
    });
    const invalid = response.responses.flatMap((result, index) => {
      const code = result.error?.code ?? "";
      return !result.success && ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(code)
        ? [tokenEntries[index]![1]]
        : [];
    });
    if (invalid.length) {
      const batch = db.batch();
      invalid.forEach((reference) => batch.set(reference, { active: false, invalidatedAt: FieldValue.serverTimestamp() }, { merge: true }));
      await batch.commit();
    }
  } catch (error) {
    console.error(JSON.stringify({
      level: "warn",
      event: "push_delivery_failed",
      message: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    }));
  }
}

export function activityTimestamp(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : new Date(0).toISOString();
}
