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
import { assertGameCanBePlayed } from "@/lib/game-access";

export interface Player {
  playerId: string;
  userId?: string;
  name: string;
  score: number;
  isWinner: boolean;
  placement?: number;
  team?: string;
  role?: string;
  faction?: string;
}

export interface SessionRound {
  label: string;
  results: Array<{ playerIndex: number; score: number; isWinner: boolean }>;
  cooperativeOutcome: "win" | "loss" | "draw" | null;
}

export type AddPlaySessionData = Omit<PlaySessionInput, "playedAt"> & { playedAt?: Date | string };
export type UpdatePlaySessionData = Omit<Partial<AddPlaySessionData>, "tournamentId"> & { tournamentId?: string | null; revisionReason: string };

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
  resultType: "competitive" | "cooperative";
  cooperativeOutcome: "win" | "loss" | "draw" | null;
  rounds: SessionRound[];
}

export interface SessionRevision {
  id: string;
  action: "updated" | "archived";
  reason: string;
  changedAt: string;
  changedByName: string;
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
    resultType: data.resultType === "cooperative" ? "cooperative" : "competitive",
    cooperativeOutcome: ["win", "loss", "draw"].includes(data.cooperativeOutcome) ? data.cooperativeOutcome : null,
    rounds: Array.isArray(data.rounds) ? data.rounds as SessionRound[] : [],
  };
}

function applyCooperativeOutcome(players: Player[], resultType: "competitive" | "cooperative", outcome: "win" | "loss" | "draw" | null) {
  if (resultType !== "cooperative") return players;
  return players.map((player) => ({ ...player, isWinner: outcome === "win" }));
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
      if (parsed.resultType === "cooperative") throw new Error("Tournament sessions must use competitive results.");
    }

    const resolvedPlayers = await resolvePlayersInTransaction(transaction, context.householdId, parsed.players);
    const players = applyCooperativeOutcome(resolvedPlayers, parsed.resultType, parsed.cooperativeOutcome);
    assertGameCanBePlayed(game.data() ?? {}, players);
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
      resultType: parsed.resultType,
      cooperativeOutcome: parsed.cooperativeOutcome,
      rounds: parsed.rounds,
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
      const removed = !tournament.exists || Boolean(tournament.get("archivedAt"));
      if (removed && tournamentId === currentTournamentId) {
        // The play stays linked to a tournament that has since been removed.
        tournament = null;
      } else {
        if (removed || tournament.get("status") !== "Active") throw new Error("The selected tournament is not active.");
        if (!(tournament.get("gameIds") as string[]).includes(gameId)) throw new Error("That game is not part of the tournament.");
      }
    }
    const resolvedPlayers = parsed.players
      ? await resolvePlayersInTransaction(transaction, context.householdId, parsed.players)
      : undefined;
    const effectiveResultType = parsed.resultType ?? (current.get("resultType") === "cooperative" ? "cooperative" : "competitive");
    const effectiveCooperativeOutcome = parsed.cooperativeOutcome !== undefined
      ? parsed.cooperativeOutcome
      : (["win", "loss", "draw"].includes(current.get("cooperativeOutcome")) ? current.get("cooperativeOutcome") : null);
    const effectivePlayers = applyCooperativeOutcome(resolvedPlayers ?? current.get("players") as Player[], effectiveResultType, effectiveCooperativeOutcome);
    const validated = playSessionInputSchema.parse({
      gameId,
      playTime: parsed.playTime ?? Number(current.get("playTime")),
      players: effectivePlayers,
      tournamentId: tournamentId ?? undefined,
      playedAt: parsed.playedAt ?? toIso(current.get("playedAt")),
      notes: parsed.notes !== undefined ? parsed.notes : current.get("notes") ?? undefined,
      resultType: effectiveResultType,
      cooperativeOutcome: effectiveCooperativeOutcome,
      rounds: parsed.rounds ?? current.get("rounds") ?? [],
    });
    if (tournament && validated.resultType === "cooperative") throw new Error("Tournament sessions must use competitive results.");
    const currentPlayerIds = ((current.get("players") ?? []) as Player[]).map((player) => player.playerId).sort().join("|");
    const nextPlayerIds = effectivePlayers.map((player) => player.playerId).sort().join("|");
    const accessRelevantChange = gameId !== String(current.get("gameId"))
      || tournamentId !== currentTournamentId
      || nextPlayerIds !== currentPlayerIds;
    if (accessRelevantChange) {
      assertGameCanBePlayed(game.data() ?? {}, effectivePlayers);
    }
    if (tournament) {
      const allowedPlayers = tournament.get("playerIds") as string[];
      if (effectivePlayers.some((player) => !allowedPlayers.includes(player.playerId))) {
        throw new Error("Every player must be registered in the tournament.");
      }
    }
    const revisionReference = householdCollection(context.householdId, "sessionRevisions").doc();
    transaction.create(revisionReference, {
      sessionId: id,
      action: "updated",
      reason: parsed.revisionReason,
      before: current.data(),
      changedBy: context.user.uid,
      changedByName: String(context.user.name ?? context.user.email ?? "Member"),
      changedAt: FieldValue.serverTimestamp(),
    });
    transaction.update(sessionRef, {
      gameId: validated.gameId,
      gameNameSnapshot: String(game.get("name")),
      playTime: validated.playTime,
      players: effectivePlayers,
      tournamentId: validated.tournamentId ?? null,
      notes: validated.notes || null,
      playedAt: validated.playedAt ? Timestamp.fromDate(validated.playedAt) : current.get("playedAt"),
      resultType: validated.resultType,
      cooperativeOutcome: validated.cooperativeOutcome,
      rounds: validated.rounds,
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
  await reference.firestore.runTransaction(async (transaction) => {
    const latest = await transaction.get(reference);
    if (!latest.exists || latest.get("archivedAt")) throw new Error("Play session not found.");
    if (latest.get("createdBy") !== context.user.uid && !["owner", "admin"].includes(context.role)) {
      throw new Error("Only the person who logged this session or a household administrator can delete it.");
    }
    if (latest.get("tournamentId")) {
      const tournament = await transaction.get(householdCollection(context.householdId, "tournaments").doc(String(latest.get("tournamentId"))));
      if (tournament.exists && tournament.get("status") === "Completed") throw new Error("Completed tournament sessions cannot be deleted.");
    }
    const revisionReference = householdCollection(context.householdId, "sessionRevisions").doc();
    transaction.create(revisionReference, { sessionId: id, action: "archived", reason: "Session deleted", before: latest.data(), changedBy: context.user.uid, changedByName: String(context.user.name ?? context.user.email ?? "Member"), changedAt: FieldValue.serverTimestamp() });
    transaction.update(reference, { archivedAt: FieldValue.serverTimestamp(), archivedBy: context.user.uid });
  });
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

export async function getPlaySessionById(id: string): Promise<PlaySession | null> {
  const context = await requireHousehold();
  const document = await householdCollection(context.householdId, "playSessions").doc(id).get();
  if (!document.exists || document.get("archivedAt")) return null;
  return fromFirestore(document, context.user.uid, ["owner", "admin"].includes(context.role));
}

export async function getPlaySessionRevisions(sessionId: string): Promise<SessionRevision[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "sessionRevisions")
    .where("sessionId", "==", sessionId)
    .orderBy("changedAt", "desc")
    .limit(50)
    .get();
  return snapshot.docs.map((document) => ({
    id: document.id,
    action: document.get("action") === "archived" ? "archived" : "updated",
    reason: String(document.get("reason") ?? "Session changed"),
    changedAt: toIso(document.get("changedAt")),
    changedByName: String(document.get("changedByName") ?? "Member"),
  }));
}

export async function getGamesAndTournamentsForSession() {
  const [context, games, tournaments, players, recent] = await Promise.all([requireHousehold(), getGames(), getActiveTournaments(), getPlayers(), getPlaySessions(1)]);
  return { games, tournaments, players, recentSession: recent[0] ?? null, draftKey: `gamehub-play-draft_${context.user.uid}_${context.householdId}` };
}
