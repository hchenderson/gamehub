"use server";

import { FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { playerMergeSchema, playerProfileSchema } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { recordActivity } from "@/server/activity";
import { householdCollection, householdRef } from "@/server/paths";
import { normalizePlayerName } from "@/server/repositories/player-repository";

export interface HouseholdPlayer {
  id: string;
  displayName: string;
  nickname?: string;
  linkedUserId?: string;
  createdAt?: string;
  isCurrentUser?: boolean;
}

function toPlayer(document: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot, currentUserId?: string): HouseholdPlayer {
  return {
    id: document.id,
    displayName: String(document.get("displayName") ?? "Player"),
    nickname: document.get("nickname") ? String(document.get("nickname")) : undefined,
    linkedUserId: document.get("linkedUserId") ?? undefined,
    createdAt: document.get("createdAt") instanceof Timestamp ? document.get("createdAt").toDate().toISOString() : undefined,
    isCurrentUser: document.get("linkedUserId") === currentUserId,
  };
}

async function allCollectionDocuments(collection: FirebaseFirestore.CollectionReference) {
  const documents: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    let query = collection.orderBy(FieldPath.documentId()).limit(250);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    documents.push(...page.docs);
    if (page.size < 250) break;
    cursor = page.docs.at(-1);
  }
  return documents;
}

export async function getPlayers(): Promise<HouseholdPlayer[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "players")
    .where("status", "==", "active")
    .orderBy("displayName")
    .limit(500)
    .get();
  return snapshot.docs.map((document) => toPlayer(document, context.user.uid));
}

export async function updatePlayerProfileAction(playerId: string, input: { displayName: string; nickname?: string }) {
  const context = await requireHousehold();
  const parsed = playerProfileSchema.parse(input);
  const reference = householdCollection(context.householdId, "players").doc(playerId);
  const player = await reference.get();
  if (!player.exists || player.get("status") !== "active") throw new Error("Player not found.");
  if (player.get("linkedUserId") !== context.user.uid && !["owner", "admin"].includes(context.role)) {
    throw new Error("You can only edit your own player identity.");
  }
  await reference.update({
    displayName: parsed.displayName,
    normalizedName: normalizePlayerName(parsed.displayName),
    nickname: parsed.nickname || null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: context.user.uid,
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "player.updated",
    summary: `updated ${parsed.displayName}'s household profile`,
    targetType: "player",
    targetId: playerId,
  });
  revalidatePath("/players");
}

export async function claimPlayerAction(playerId: string) {
  const context = await requireHousehold();
  const target = await householdCollection(context.householdId, "players").doc(playerId).get();
  if (!target.exists || target.get("status") !== "active") throw new Error("Player not found.");
  const linkedUserId = target.get("linkedUserId") as string | null | undefined;
  if (linkedUserId && linkedUserId !== context.user.uid) throw new Error("That player is already linked to another account.");

  const linkedPlayers = await householdCollection(context.householdId, "players")
    .where("linkedUserId", "==", context.user.uid)
    .where("status", "==", "active")
    .limit(5)
    .get();
  for (const linked of linkedPlayers.docs) {
    if (linked.id !== playerId) await mergePlayerRecords(context.householdId, linked.id, playerId, actorFrom(context), true);
  }
  await householdCollection(context.householdId, "players").doc(playerId).set({
    linkedUserId: context.user.uid,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: context.user.uid,
  }, { merge: true });
  await householdRef(context.householdId).collection("members").doc(context.user.uid).set({ playerId }, { merge: true });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "player.claimed",
    summary: `claimed the player record ${String(target.get("displayName") ?? "Player")}`,
    targetType: "player",
    targetId: playerId,
  });
  revalidatePath("/players");
}

export async function mergePlayersAction(input: { sourcePlayerId: string; targetPlayerId: string }) {
  const context = await requireHousehold(["owner", "admin"]);
  const parsed = playerMergeSchema.parse(input);
  await mergePlayerRecords(context.householdId, parsed.sourcePlayerId, parsed.targetPlayerId, actorFrom(context), false);
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "player.merged",
    summary: "merged duplicate player records",
    targetType: "player",
    targetId: parsed.targetPlayerId,
    metadata: { sourcePlayerId: parsed.sourcePlayerId },
  });
  revalidatePath("/", "layout");
}

interface MergeActor { id: string; name: string }

function actorFrom(context: { user: { uid: string; name?: string; email?: string } }): MergeActor {
  return { id: context.user.uid, name: String(context.user.name ?? context.user.email ?? "Member") };
}

async function mergePlayerRecords(
  householdId: string,
  sourcePlayerId: string,
  targetPlayerId: string,
  actor: MergeActor,
  allowSameLinkedUser: boolean,
) {
  const players = householdCollection(householdId, "players");
  const [source, target] = await Promise.all([players.doc(sourcePlayerId).get(), players.doc(targetPlayerId).get()]);
  if (!source.exists || source.get("status") !== "active") return;
  if (!target.exists || target.get("status") !== "active") throw new Error("The destination player is unavailable.");
  const sourceUser = source.get("linkedUserId") as string | null | undefined;
  const targetUser = target.get("linkedUserId") as string | null | undefined;
  if (sourceUser && targetUser && sourceUser !== targetUser) throw new Error("Linked accounts cannot be merged.");
  if (!allowSameLinkedUser && sourceUser && !targetUser) {
    throw new Error("Use the claim workflow to move a linked account onto another player record.");
  }

  const operationId = `${sourcePlayerId}_${targetPlayerId}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const operation = householdCollection(householdId, "playerMerges").doc(operationId);
  const [sessions, tournaments] = await Promise.all([
    allCollectionDocuments(householdCollection(householdId, "playSessions")),
    allCollectionDocuments(householdCollection(householdId, "tournaments")),
  ]);
  const updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>; revision?: FirebaseFirestore.DocumentData }> = [];

  const targetName = String(target.get("displayName") ?? "Player");
  const activeSessions = sessions.filter((session) => !session.get("archivedAt"));
  const activeTournaments = tournaments.filter((tournament) => !tournament.get("archivedAt"));

  // Two records that took part in the same play or tournament competed against
  // each other. Combining them would invent a score, so refuse before writing.
  const appearsTogether = (ids: unknown[]) => ids.includes(sourcePlayerId) && ids.includes(targetPlayerId);
  if (activeSessions.some((session) => appearsTogether(((session.get("players") ?? []) as Array<{ playerId?: string }>).map((entry) => entry.playerId)))) {
    throw new Error("These players appear together in a recorded play, so they cannot be merged. Correct that play first.");
  }
  if (activeTournaments.some((tournament) => appearsTogether((tournament.get("playerIds") ?? []) as string[]))) {
    throw new Error("These players are both registered in the same tournament, so they cannot be merged.");
  }

  const moveId = (id: string) => id === sourcePlayerId ? targetPlayerId : id;

  activeSessions.forEach((session) => {
    const entries = (session.get("players") ?? []) as Array<Record<string, unknown>>;
    if (!entries.some((entry) => entry.playerId === sourcePlayerId)) return;
    const linkedUserId = targetUser ?? sourceUser;
    // Keep every entry in place: round results refer to players by position.
    const players = entries.map((entry) => entry.playerId === sourcePlayerId
      ? { ...entry, playerId: targetPlayerId, name: targetName, ...(linkedUserId ? { userId: linkedUserId } : {}) }
      : entry);
    updates.push({
      ref: session.ref,
      data: { players, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.id },
      revision: {
        sessionId: session.id,
        action: "updated",
        reason: "Merged duplicate player records",
        before: session.data(),
        changedBy: actor.id,
        changedByName: actor.name,
        changedAt: FieldValue.serverTimestamp(),
      },
    });
  });

  activeTournaments.forEach((tournament) => {
    const ids = (tournament.get("playerIds") ?? []) as string[];
    if (!ids.includes(sourcePlayerId)) return;
    const names = (tournament.get("playerNames") ?? []) as string[];
    const matches = ((tournament.get("matches") ?? []) as Array<Record<string, unknown>>).map((match) => ({
      ...match,
      ...(Array.isArray(match.playerIds) ? { playerIds: (match.playerIds as string[]).map(moveId) } : {}),
      ...(match.scores && typeof match.scores === "object"
        ? { scores: Object.fromEntries(Object.entries(match.scores).map(([id, score]) => [moveId(id), score])) }
        : {}),
      ...(match.winnerId === sourcePlayerId ? { winnerId: targetPlayerId } : {}),
    }));
    const standings = tournament.get("finalStandings") as Array<Record<string, unknown>> | undefined;
    const champions = tournament.get("championPlayerIds") as string[] | undefined;
    updates.push({
      ref: tournament.ref,
      data: {
        playerIds: ids.map(moveId),
        playerNames: ids.map((id, index) => id === sourcePlayerId ? targetName : names[index] ?? "Player"),
        matches,
        ...(Array.isArray(standings)
          ? { finalStandings: standings.map((entry) => entry.playerId === sourcePlayerId ? { ...entry, playerId: targetPlayerId, name: targetName } : entry) }
          : {}),
        ...(Array.isArray(champions) ? { championPlayerIds: champions.map(moveId) } : {}),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.id,
      },
    });
  });

  await operation.set({
    sourcePlayerId,
    targetPlayerId,
    status: "running",
    startedAt: FieldValue.serverTimestamp(),
    startedBy: actor.id,
  }, { merge: true });

  for (let index = 0; index < updates.length; index += 200) {
    const batch = players.firestore.batch();
    updates.slice(index, index + 200).forEach((update) => {
      batch.update(update.ref, update.data);
      if (update.revision) batch.create(householdCollection(householdId, "sessionRevisions").doc(), update.revision);
    });
    await batch.commit();
  }

  const batch = players.firestore.batch();
  batch.set(players.doc(targetPlayerId), {
    linkedUserId: targetUser ?? sourceUser ?? null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.id,
  }, { merge: true });
  batch.update(players.doc(sourcePlayerId), {
    status: "merged",
    mergedIntoPlayerId: targetPlayerId,
    archivedAt: FieldValue.serverTimestamp(),
    archivedBy: actor.id,
  });
  if (sourceUser) batch.set(householdRef(householdId).collection("members").doc(sourceUser), { playerId: targetPlayerId }, { merge: true });
  batch.set(operation, { status: "completed", completedAt: FieldValue.serverTimestamp(), updatedDocuments: updates.length }, { merge: true });
  await batch.commit();
}
