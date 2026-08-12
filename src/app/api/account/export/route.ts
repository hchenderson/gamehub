import { NextResponse } from "next/server";
import { FieldPath, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getCurrentUser } from "@/server/auth";
import { enforceRateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

function serialize(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, serialize(entry)]));
  return value;
}

async function documents(collection: FirebaseFirestore.CollectionReference) {
  const rows: Array<{ id: string } & Record<string, unknown>> = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    let query = collection.orderBy(FieldPath.documentId()).limit(500);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    rows.push(...page.docs.map((document) => ({ id: document.id, ...serialize(document.data()) as Record<string, unknown> })));
    if (page.size < 500) break;
    cursor = page.docs.at(-1);
  }
  return rows;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await enforceRateLimit({ key: `account-export_${user.uid}`, limit: 3, windowMs: 60 * 60 * 1_000 });
  const db = getAdminDb();
  const userRef = db.collection("users").doc(user.uid);
  const [profile, memberships, notifications] = await Promise.all([
    userRef.get(), documents(userRef.collection("memberships")), documents(userRef.collection("notifications")),
  ]);
  const householdData = await Promise.all(memberships.filter((membership) => !(membership as Record<string, unknown>).archivedAt).map(async (membership) => {
    const household = db.collection("households").doc(membership.id);
    const access = await household.collection("members").doc(user.uid).get();
    if (!access.exists) return null;
    const [summary, players, sessions, gameNights, tournaments] = await Promise.all([
      household.get(),
      household.collection("players").where("linkedUserId", "==", user.uid).limit(20).get(),
      documents(household.collection("playSessions")),
      documents(household.collection("gameNights")),
      documents(household.collection("tournaments")),
    ]);
    return {
      id: household.id,
      name: String(summary.get("name") ?? "Household"),
      membership,
      linkedPlayers: players.docs.map((document) => ({ id: document.id, ...serialize(document.data()) as Record<string, unknown> })),
      playSessions: sessions.filter((document) => ((document.players ?? []) as Array<{ userId?: string }>).some((player) => player.userId === user.uid)),
      gameNights,
      tournaments,
    };
  }));
  const payload = JSON.stringify({
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    account: { uid: user.uid, ...serialize(profile.data() ?? {}) as Record<string, unknown> },
    notifications,
    households: householdData.filter(Boolean),
  }, null, 2);
  return new NextResponse(payload, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gamehub-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
