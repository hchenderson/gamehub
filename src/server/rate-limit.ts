import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";

interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export async function enforceRateLimit({ key, limit, windowMs }: RateLimitOptions) {
  const reference = getAdminDb().collection("rateLimits").doc(key.replace(/[^a-zA-Z0-9_-]/g, "_"));
  await reference.firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const now = Date.now();
    const windowStartedAt = snapshot.get("windowStartedAt") as Timestamp | undefined;
    const withinWindow = windowStartedAt && now - windowStartedAt.toMillis() < windowMs;
    const count = withinWindow ? Number(snapshot.get("count") ?? 0) : 0;
    if (count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - windowStartedAt!.toMillis())) / 1_000));
      throw new Error(`Too many requests. Try again in ${retryAfterSeconds} seconds.`);
    }
    transaction.set(reference, {
      count: count + 1,
      windowStartedAt: withinWindow ? windowStartedAt : Timestamp.fromMillis(now),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + windowMs * 2),
    }, { merge: true });
  });
}
