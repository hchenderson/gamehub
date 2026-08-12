"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import {
  playSessionInputSchema,
  playSessionUpdateSchema,
  type PlaySessionInput,
} from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { resolvePlayersInTransaction } from "@/server/repositories/player-repository";
import { getGames } from "./game-service";
import { getActiveTournaments } from "./tournament-service";
import { getPlayers } from "./player-service";
import { enforceRateLimit } from "@/server/rate-limit";
import { recordActivity } from "@/server/activity";

export interface Player {
  playerId: string;
  userId?: string;
  name: string;
  score: number;
  isWinner: boolean;
  placement?: number;
  team?: string;
}

export type AddPlaySessionData = Omit<PlaySessionInput, "playedAt"> & { playedAt?: Date | string };
export type UpdatePlaySessionData = Omit<Partial<AddPlaySessionData>, "tournamentId"> & { tournamentId?: string | null };

export interface PlaySession {
  id: string;
  gameId: string;
  gameNameSnapshot: string;
  playTime: number;
  players: Player[];
  tournamentId?: string;
  notes?: string;
  playedAt: string;
  updatedAt?: string;
  householdName?: string;
  canEdit?: boolean;
}

function toIso(value: unknown) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  throw new Error("A stored play session has an invalid timestamp.");
}

function fromFirestore(document: FirebaseFirestore.DocumentSnapshot, userId?: string, canManage = false): PlaySession {
  const data = document.data() ?? {};
  return {
    id: document.id,
    gameId: String(data.gameId),
    gameNameSnapshot: String(data.gameNameSnapshot ?? "Unknown Game"),
    playTime: Number(data.playTime),
    players: Array.isArray(data.players) ? data.players as Player[] : [],
    tournamentId: data.tournamentId ? String(data.tournamentId) : undefined,
    notes: data.notes ? String(data.notes) : undefined,
    playedAt: toIso(data.playedAt),
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : undefined,
    canEdit: canManage || data.createdBy === userId,
  };
}

export async function addPlaySession(input: AddPlaySessionData): Promise<string> {
  const context = await requireHousehold();
  await enforceRateLimit({ key: `play-create_${context.user.uid}`, limit: 60, windowMs: 60 * 60 * 1_000 });
  const parsed = playSessionInputSchema.parse(input);
  const db = householdCollection(context.householdId, "playSessions").firestore;
  const sessionRef = parsed.clientRequestId
    ? householdCollection(context.householdId, "playSessions").doc(`request_${parsed.clientRequestId}`)
    : householdCollection(context.householdId, "playSessions").doc();

  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(sessionRef);
    if (existing.exists) return;
    const gameRef = householdCollection(context.householdId, "games").doc(parsed.gameId);
    const game = await transaction.get(gameRef);
    if (!game.exists || game.get("archivedAt")) throw new Error("The selected game is unavailable.");

    let tournament: FirebaseFirestore.DocumentSnapshot | undefined;
    if (parsed.tournamentId) {
      tournament = await transaction.get(householdCollection(context.householdId, "tournaments").doc(parsed.tournamentId));
      if (!tournament.exists || tournament.get("archivedAt") || tournament.get("status") !== "Active") {
        throw new Error("The selected tournament is not active.");
      }
      const allowedGames = tournament.get("gameIds") as string[];
      if (!allowedGames.includes(parsed.gameId)) throw new Error("That game is not part of the tournament.");
    }

    const players = await resolvePlayersInTransaction(transaction, context.householdId, parsed.players);
    if (tournament) {
      const allowedPlayers = tournament.get("playerIds") as string[] | undefined;
      if (allowedPlayers?.length && players.some((player) => !allowedPlayers.includes(player.playerId))) {
        throw new Error("Every player must be registered in the tournament.");
      }
    }

    transaction.create(sessionRef, {
      gameId: parsed.gameId,
      gameNameSnapshot: String(game.get("name")),
      playTime: parsed.playTime,
      players,
      tournamentId: parsed.tournamentId ?? null,
      notes: parsed.notes ?? null,
      clientRequestId: parsed.clientRequestId ?? null,
      playedAt: parsed.playedAt ? Timestamp.fromDate(parsed.playedAt) : FieldValue.serverTimestamp(),
      createdBy: context.user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      archivedAt: null,
    });
  });

  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "play.created",
    summary: "logged a play session",
    targetType: "playSession",
    targetId: sessionRef.id,
    href: `/games/${parsed.gameId}`,
  });

  revalidatePath("/", "layout");
  return sessionRef.id;
}

export async function updatePlaySession(id: string, input: UpdatePlaySessionData): Promise<void> {
  const context = await requireHousehold();
  const parsed = playSessionUpdateSchema.parse(input);
  const sessionRef = householdCollection(context.householdId, "playSessions").doc(id);
  const db = sessionRef.firestore;

  await db.runTransaction(async (transaction) => {
    const current = await transaction.get(sessionRef);
    if (!current.exists || current.get("archivedAt")) throw new Error("Play session not found.");
    if (current.get("createdBy") !== context.user.uid && !["owner", "admin"].includes(context.role)) {
      throw new Error("Only the person who logged this session or a household administrator can edit it.");
    }
    const currentTournamentId = current.get("tournamentId") ? String(current.get("tournamentId")) : null;
    if (currentTournamentId) {
      const currentTournament = await transaction.get(householdCollection(context.householdId, "tournaments").doc(currentTournamentId));
      if (currentTournament.exists && currentTournament.get("status") === "Completed") {
        throw new Error("Completed tournament sessions cannot be changed.");
      }
    }
    const gameId = parsed.gameId ?? String(current.get("gameId"));
    const game = await transaction.get(householdCollection(context.householdId, "games").doc(gameId));
    if (!game.exists || game.get("archivedAt")) throw new Error("The selected game is unavailable.");
    const tournamentId = parsed.tournamentId !== undefined ? parsed.tournamentId : currentTournamentId;
    let tournament: FirebaseFirestore.DocumentSnapshot | null = null;
    if (tournamentId) {
      tournament = await transaction.get(householdCollection(context.householdId, "tournaments").doc(tournamentId));
      if (!tournament.exists || tournament.get("archivedAt") || tournament.get("status") !== "Active") {
        throw new Error("The selected tournament is not active.");
      }
      if (!(tournament.get("gameIds") as string[]).includes(gameId)) throw new Error("That game is not part of the tournament.");
    }
    const players = parsed.players
      ? await resolvePlayersInTransaction(transaction, context.householdId, parsed.players)
      : undefined;
    const effectivePlayers = players ?? current.get("players") as Player[];
    if (tournament) {
      const allowedPlayers = tournament.get("playerIds") as string[];
      if (effectivePlayers.some((player) => !allowedPlayers.includes(player.playerId))) {
        throw new Error("Every player must be registered in the tournament.");
      }
    }
    transaction.update(sessionRef, {
      ...(parsed.gameId ? { gameId: parsed.gameId, gameNameSnapshot: String(game.get("name")) } : {}),
      ...(parsed.playTime ? { playTime: parsed.playTime } : {}),
      ...(players ? { players } : {}),
      ...(parsed.tournamentId !== undefined ? { tournamentId: parsed.tournamentId } : {}),
      ...(parsed.notes !== undefined ? { notes: parsed.notes ?? null } : {}),
      ...(parsed.playedAt ? { playedAt: Timestamp.fromDate(parsed.playedAt) } : {}),
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "play.updated",
    summary: "edited a play session",
    targetType: "playSession",
    targetId: id,
  });
  revalidatePath("/", "layout");
}

export async function deletePlaySession(id: string): Promise<void> {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "playSessions").doc(id);
  const current = await reference.get();
  if (!current.exists || current.get("archivedAt")) throw new Error("Play session not found.");
  if (current.get("createdBy") !== context.user.uid && !["owner", "admin"].includes(context.role)) {
    throw new Error("Only the person who logged this session or a household administrator can delete it.");
  }
  if (current.get("tournamentId")) {
    const tournament = await householdCollection(context.householdId, "tournaments").doc(String(current.get("tournamentId"))).get();
    if (tournament.exists && tournament.get("status") === "Completed") {
      throw new Error("Completed tournament sessions cannot be deleted.");
    }
  }
  await reference.update({ archivedAt: FieldValue.serverTimestamp(), archivedBy: context.user.uid });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "play.archived",
    summary: "deleted a play session",
    targetType: "playSession",
    targetId: id,
  });
  revalidatePath("/", "layout");
}

export async function deletePlaySessionAction(sessionId: string) {
  await deletePlaySession(sessionId);
}

export async function getPlaySessions(limit = 250): Promise<PlaySession[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "playSessions")
    .where("archivedAt", "==", null)
    .orderBy("playedAt", "desc")
    .limit(Math.min(Math.max(limit, 1), 500))
    .get();
  return snapshot.docs.map((document) => fromFirestore(document, context.user.uid, ["owner", "admin"].includes(context.role)));
}

export async function getPlaySessionsByGameId(gameId: string): Promise<PlaySession[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "playSessions")
    .where("gameId", "==", gameId)
    .where("archivedAt", "==", null)
    .orderBy("playedAt", "desc")
    .limit(250)
    .get();
  return snapshot.docs.map((document) => fromFirestore(document, context.user.uid, ["owner", "admin"].includes(context.role)));
}

export async function getPlaySessionsByTournamentId(tournamentId: string): Promise<PlaySession[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "playSessions")
    .where("tournamentId", "==", tournamentId)
    .where("archivedAt", "==", null)
    .orderBy("playedAt", "desc")
    .limit(500)
    .get();
  return snapshot.docs.map((document) => fromFirestore(document, context.user.uid, ["owner", "admin"].includes(context.role)));
}

export async function getGamesAndTournamentsForSession() {
  const [context, games, tournaments, players, recent] = await Promise.all([requireHousehold(), getGames(), getActiveTournaments(), getPlayers(), getPlaySessions(1)]);
  return { games, tournaments, players, recentSession: recent[0] ?? null, draftKey: `gamehub-play-draft_${context.user.uid}_${context.householdId}` };
}
