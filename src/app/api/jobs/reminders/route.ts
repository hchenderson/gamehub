import { NextResponse, type NextRequest } from "next/server";
import { FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { recordActivity } from "@/server/activity";
import { OAuth2Client } from "google-auth-library";

const oidc = new OAuth2Client();

async function activeHouseholdIds() {
  const collection = getAdminDb().collection("households");
  const ids: string[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    let query = collection.orderBy(FieldPath.documentId()).limit(250);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    ids.push(...page.docs.filter((document) => !document.get("archivedAt")).map((document) => document.id));
    if (page.size < 250) break;
    cursor = page.docs.at(-1);
  }
  return ids;
}

async function authorized(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const token = authorization.slice("Bearer ".length);
  if (process.env.JOB_SECRET && token === process.env.JOB_SECRET) return true;
  const schedulerEmail = process.env.SCHEDULER_SERVICE_ACCOUNT;
  const audience = process.env.REMINDER_JOB_AUDIENCE;
  if (!schedulerEmail || !audience) return false;
  try {
    const ticket = await oidc.verifyIdToken({ idToken: token, audience });
    const payload = ticket.getPayload();
    return payload?.email === schedulerEmail && payload.email_verified === true;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!(await authorized(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getAdminDb();
  const now = Date.now();
  const householdIds = await activeHouseholdIds();
  let sent = 0;
  for (const householdId of householdIds) {
    const nights = await db.collection("households").doc(householdId).collection("gameNights")
      .where("status", "==", "planned")
      .where("startsAt", ">=", Timestamp.fromMillis(now + 23 * 60 * 60 * 1_000))
      .where("startsAt", "<=", Timestamp.fromMillis(now + 25 * 60 * 60 * 1_000))
      .limit(25)
      .get();
    for (const night of nights.docs) {
      const startsAt = night.get("startsAt") as Timestamp;
      const marker = db.collection("jobRuns").doc(`game-night-reminder_${householdId}_${night.id}_${startsAt.toMillis()}`);
      const shouldSend = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(marker);
        if (existing.exists) return false;
        transaction.create(marker, { createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 90 * 24 * 60 * 60 * 1_000), type: "game-night-reminder", householdId, gameNightId: night.id });
        return true;
      });
      if (!shouldSend) continue;
      try {
        await recordActivity({
          householdId,
          actorId: "system",
          actorName: "GameHub",
          type: "gameNight.reminder",
          summary: `${String(night.get("title") ?? "Game night")} starts tomorrow`,
          targetType: "gameNight",
          targetId: night.id,
          notifyUserIds: night.get("invitedUserIds") ?? [],
          href: "/game-nights",
        });
        await marker.update({ status: "completed", completedAt: FieldValue.serverTimestamp() });
        sent += 1;
      } catch (error) {
        await marker.delete().catch(() => undefined);
        throw error;
      }
    }
    const loans = await db.collection("households").doc(householdId).collection("gameLoans")
      .where("status", "==", "active")
      .where("dueAt", "<=", Timestamp.fromMillis(now + 25 * 60 * 60 * 1_000))
      .limit(100)
      .get();
    for (const loan of loans.docs) {
      const dueAt = loan.get("dueAt") as Timestamp | null;
      if (!(dueAt instanceof Timestamp)) continue;
      const overdue = dueAt.toMillis() < now;
      const withinReminderWindow = overdue || dueAt.toMillis() >= now + 23 * 60 * 60 * 1_000;
      if (!withinReminderWindow) continue;
      const kind = overdue ? "overdue" : "due";
      const marker = db.collection("jobRuns").doc(`game-loan-${kind}_${householdId}_${loan.id}_${dueAt.toMillis()}`);
      const shouldSend = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(marker);
        if (existing.exists) return false;
        transaction.create(marker, { createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 90 * 24 * 60 * 60 * 1_000), type: `game-loan-${kind}`, householdId, loanId: loan.id });
        return true;
      });
      if (!shouldSend) continue;
      try {
        await recordActivity({
          householdId,
          actorId: "system",
          actorName: "GameHub",
          type: `game.loan_${kind}`,
          summary: `${String(loan.get("gameNameSnapshot") ?? "A game")} ${overdue ? "is overdue from" : "is due back tomorrow from"} ${String(loan.get("borrowerName") ?? "the borrower")}`,
          targetType: "game",
          targetId: String(loan.get("gameId")),
          notifyUserIds: loan.get("responsibleUserIds") ?? [],
          href: `/games/${String(loan.get("gameId"))}`,
        });
        await marker.update({ status: "completed", completedAt: FieldValue.serverTimestamp() });
        sent += 1;
      } catch (error) {
        await marker.delete().catch(() => undefined);
        throw error;
      }
    }
  }
  return NextResponse.json({ ok: true, householdsChecked: householdIds.length, remindersSent: sent });
}
