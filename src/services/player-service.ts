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
    if (linked.id !== playerId) await mergePlayerRecords(context.householdId, linked.id, playerId, context.user.uid, true);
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
  await mergePlayerRecords(context.householdId, parsed.sourcePlayerId, parsed.targetPlayerId, context.user.uid, false);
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

async function mergePlayerRecords(
  householdId: string,
  sourcePlayerId: string,
  targetPlayerId: string,
  actorId: string,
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
  await operation.set({
    sourcePlayerId,
    targetPlayerId,
    status: "running",
    startedAt: FieldValue.serverTimestamp(),
    startedBy: actorId,
  }, { merge: true });

  const [sessions, tournaments] = await Promise.all([
    allCollectionDocuments(householdCollection(householdId, "playSessions")),
    allCollectionDocuments(householdCollection(householdId, "tournaments")),
  ]);
  const updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData> }> = [];

  sessions.filter((session) => !session.get("archivedAt")).forEach((session) => {
    const entries = (session.get("players") ?? []) as Array<Record<string, unknown>>;
    if (!entries.some((entry) => entry.playerId === sourcePlayerId)) return;
    const rewritten: Array<Record<string, unknown>> = [];
    let combinedTarget: Record<string, unknown> | undefined;
    for (const entry of entries) {
      if (entry.playerId !== sourcePlayerId && entry.playerId !== targetPlayerId) {
        rewritten.push(entry);
        continue;
      }
      if (!combinedTarget) {
        combinedTarget = {
          ...entry,
          playerId: targetPlayerId,
          userId: targetUser ?? sourceUser ?? entry.userId ?? null,
          name: String(target.get("displayName") ?? entry.name ?? "Player"),
        };
        rewritten.push(combinedTarget);
      } else {
        combinedTarget.score = Number(combinedTarget.score ?? 0) + Number(entry.score ?? 0);
        combinedTarget.isWinner = combinedTarget.isWinner === true || entry.isWinner === true;
        const placements = [combinedTarget.placement, entry.placement]
          .map(Number)
          .filter((placement) => Number.isInteger(placement) && placement > 0);
        if (placements.length) combinedTarget.placement = Math.min(...placements);
        else delete combinedTarget.placement;
        if (!combinedTarget.team && entry.team) combinedTarget.team = entry.team;
      }
    }
    updates.push({ ref: session.ref, data: { players: rewritten, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId } });
  });

  tournaments.filter((tournament) => !tournament.get("archivedAt")).forEach((tournament) => {
    const ids = [...(tournament.get("playerIds") ?? [])] as string[];
    if (!ids.includes(sourcePlayerId)) return;
    const names = [...(tournament.get("playerNames") ?? [])] as string[];
    const rewrittenIds: string[] = [];
    const rewrittenNames: string[] = [];
    ids.forEach((id, index) => {
      const replacement = id === sourcePlayerId ? targetPlayerId : id;
      if (rewrittenIds.includes(replacement)) return;
      rewrittenIds.push(replacement);
      rewrittenNames.push(replacement === targetPlayerId ? String(target.get("displayName") ?? "Player") : names[index] ?? "Player");
    });
    const matches = ((tournament.get("matches") ?? []) as Array<Record<string, unknown>>).map((match) => ({
      ...match,
      playerIds: Array.isArray(match.playerIds)
        ? [...new Set((match.playerIds as string[]).map((id) => id === sourcePlayerId ? targetPlayerId : id))]
        : match.playerIds,
      winnerId: match.winnerId === sourcePlayerId ? targetPlayerId : match.winnerId,
    }));
    updates.push({ ref: tournament.ref, data: { playerIds: rewrittenIds, playerNames: rewrittenNames, matches, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId } });
  });

  for (let index = 0; index < updates.length; index += 350) {
    const batch = players.firestore.batch();
    updates.slice(index, index + 350).forEach((update) => batch.update(update.ref, update.data));
    await batch.commit();
  }

  const batch = players.firestore.batch();
  batch.set(players.doc(targetPlayerId), {
    linkedUserId: targetUser ?? sourceUser ?? null,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actorId,
  }, { merge: true });
  batch.update(players.doc(sourcePlayerId), {
    status: "merged",
    mergedIntoPlayerId: targetPlayerId,
    archivedAt: FieldValue.serverTimestamp(),
    archivedBy: actorId,
  });
  if (sourceUser) batch.set(householdRef(householdId).collection("members").doc(sourceUser), { playerId: targetPlayerId }, { merge: true });
  batch.set(operation, { status: "completed", completedAt: FieldValue.serverTimestamp(), updatedDocuments: updates.length }, { merge: true });
  await batch.commit();
}
