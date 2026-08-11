import { createHash, randomBytes } from "node:crypto";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

const argumentsMap = new Map(
  process.argv.slice(2).map((argument) => {
    const [key, ...rest] = argument.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "true"];
  }),
);
const apply = argumentsMap.get("apply") === "true";
const backupConfirmed = argumentsMap.get("backup-confirmed") === "true";
const userId = argumentsMap.get("user-id");
const householdName = argumentsMap.get("household-name") ?? "My Household";
const requestedHouseholdId = argumentsMap.get("household-id");
const ownerPlayerName = argumentsMap.get("owner-player-name");

if (apply && !userId) throw new Error("Pass --user-id=<Firebase Auth UID> when using --apply.");
if (ownerPlayerName && !userId) throw new Error("Pass --user-id with --owner-player-name.");
if (apply && !backupConfirmed) throw new Error("Export Firestore first, then pass --backup-confirmed with --apply.");
if (requestedHouseholdId && !/^[A-Za-z0-9_-]{1,128}$/.test(requestedHouseholdId)) {
  throw new Error("--household-id may contain only letters, numbers, underscores, and hyphens.");
}
const destinationHouseholdId = requestedHouseholdId ?? (userId ? `legacy-${userId}` : "pending-owner");

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
const app = getApps()[0] ?? initializeApp({
  credential: projectId && clientEmail && privateKey ? cert({ projectId, clientEmail, privateKey }) : applicationDefault(),
  projectId,
});
const db = getFirestore(app);

function playerId(name: string) {
  const normalized = name.trim().toLocaleLowerCase().normalize("NFKC");
  if (ownerPlayerName && normalized === ownerPlayerName.trim().toLocaleLowerCase().normalize("NFKC")) return userId!;
  return `guest_${createHash("sha256").update(normalized).digest("hex").slice(0, 24)}`;
}

function normalizeLegacyTimestamp(value: unknown) {
  if (value instanceof Timestamp) return value;
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (value && typeof value === "object") {
    const candidate = value as { seconds?: unknown; nanoseconds?: unknown };
    if (typeof candidate.seconds === "number" && typeof candidate.nanoseconds === "number") {
      return new Timestamp(candidate.seconds, candidate.nanoseconds);
    }
  }
  throw new Error("A legacy play session has an invalid playedAt value that cannot be migrated safely.");
}

async function main() {
  const [games, sessions, tournaments, feedback, authUser] = await Promise.all([
    db.collection("games").get(),
    db.collection("playSessions").get(),
    db.collection("tournaments").get(),
    db.collection("feedback").get(),
    userId ? getAuth(app).getUser(userId) : Promise.resolve(null),
  ]);
  const names = new Map<string, Set<string>>();
  const register = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLocaleLowerCase().normalize("NFKC");
    const variants = names.get(normalized) ?? new Set<string>();
    variants.add(trimmed);
    names.set(normalized, variants);
  };
  sessions.docs.forEach((document) => (document.get("players") ?? []).forEach((player: { name?: string }) => player.name && register(player.name)));
  tournaments.docs.forEach((document) => (document.get("playerNames") ?? []).forEach((name: string) => register(name)));
  const ambiguities = [...names.entries()].filter(([, variants]) => variants.size > 1);
  const legacyFeedback = feedback.docs.filter(
    (document) => !document.get("migratedFrom") && !document.id.startsWith("legacy_"),
  );

  console.log(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    destinationHouseholdId,
    counts: { games: games.size, playSessions: sessions.size, tournaments: tournaments.size, feedback: legacyFeedback.length, players: names.size },
    playerNames: [...names.values()].map((variants) => [...variants]).flat().sort((a, b) => a.localeCompare(b)),
    nameAmbiguities: ambiguities.map(([normalized, variants]) => ({ normalized, variants: [...variants] })),
    legacyCollectionsWillBeDeleted: false,
  }, null, 2));
  if (!apply) return;
  if (!userId || !authUser) throw new Error("The migration owner account is unavailable.");

  const household = db.collection("households").doc(destinationHouseholdId);
  const displayName = authUser.displayName ?? authUser.email ?? "Owner";
  const existingInvite = await db.collection("householdInvites")
    .where("householdId", "==", household.id)
    .get();
  const inviteCode = existingInvite.docs.find((document) => document.get("active") === true)?.id
    ?? randomBytes(6).toString("hex").slice(0, 8).toUpperCase();
  const writer = db.bulkWriter();
  const now = FieldValue.serverTimestamp();

  writer.set(household, { name: householdName, createdBy: userId, ownerId: userId, createdAt: now, updatedAt: now, archivedAt: null }, { merge: true });
  writer.set(db.collection("users").doc(userId), { displayName, email: authUser.email ?? "", photoURL: authUser.photoURL ?? null, createdAt: now, updatedAt: now }, { merge: true });
  writer.set(household.collection("members").doc(userId!), { userId, displayName, email: authUser.email ?? "", role: "owner", joinedAt: now }, { merge: true });
  writer.set(db.collection("users").doc(userId).collection("memberships").doc(household.id), { householdId: household.id, householdName, role: "owner", joinedAt: now }, { merge: true });
  writer.set(db.collection("householdInvites").doc(inviteCode), { code: inviteCode, householdId: household.id, householdName, createdBy: userId, createdAt: now, expiresAt: Timestamp.fromMillis(Date.now() + 30 * 86400000), active: true }, { merge: true });

  writer.set(household.collection("players").doc(userId), { displayName, normalizedName: displayName.trim().toLocaleLowerCase().normalize("NFKC"), linkedUserId: userId, status: "active", createdAt: now, updatedAt: now }, { merge: true });
  names.forEach((variants, normalized) => {
    const name = [...variants][0]!;
    const id = playerId(name);
    writer.set(household.collection("players").doc(id), { displayName: name, normalizedName: normalized, linkedUserId: id === userId ? userId : null, status: "active", createdAt: now, updatedAt: now }, { merge: true });
  });
  games.docs.forEach((document) => writer.set(household.collection("games").doc(document.id), { ...document.data(), archivedAt: null, migratedFrom: document.ref.path, migratedAt: now }, { merge: true }));
  sessions.docs.forEach((document) => {
    const data = document.data();
    const players = (data.players ?? []).map((player: { name: string; score: number; isWinner: boolean }) => {
      const id = playerId(player.name);
      return { ...player, playerId: id, ...(id === userId ? { userId } : {}) };
    });
    const gameName = games.docs.find((game) => game.id === data.gameId)?.get("name") ?? "Unknown Game";
    writer.set(household.collection("playSessions").doc(document.id), { ...data, playedAt: normalizeLegacyTimestamp(data.playedAt), players, gameNameSnapshot: gameName, archivedAt: null, migratedFrom: document.ref.path, migratedAt: now }, { merge: true });
  });
  tournaments.docs.forEach((document) => {
    const data = document.data();
    writer.set(household.collection("tournaments").doc(document.id), { ...data, playerIds: (data.playerNames ?? []).map(playerId), archivedAt: null, migratedFrom: document.ref.path, migratedAt: now }, { merge: true });
  });
  legacyFeedback.forEach((document) => writer.set(db.collection("feedback").doc(`legacy_${document.id}`), { ...document.data(), userId, householdId: household.id, category: "other", status: "new", migratedFrom: document.ref.path, migratedAt: now }, { merge: true }));
  await writer.close();
  console.log(JSON.stringify({ migrated: true, householdId: household.id, inviteCode, legacyCollectionsPreserved: true }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
