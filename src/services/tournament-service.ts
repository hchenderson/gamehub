"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { tournamentInputSchema, type TournamentInput } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { resolvePlayersInTransaction } from "@/server/repositories/player-repository";

export type AddTournamentData = TournamentInput;

export interface Tournament extends TournamentInput {
  id: string;
  playerIds: string[];
  createdAt: string;
  completedAt?: string;
  finalStandings?: Array<{ playerId: string; name: string; plays: number; wins: number; winRate: number }>;
  championPlayerIds?: string[];
}

function toIso(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : new Date(0).toISOString();
}

function fromFirestore(document: FirebaseFirestore.DocumentSnapshot): Tournament {
  const data = document.data() ?? {};
  return {
    id: document.id,
    name: String(data.name),
    gameIds: Array.isArray(data.gameIds) ? data.gameIds : [],
    playerIds: Array.isArray(data.playerIds) ? data.playerIds : [],
    playerNames: Array.isArray(data.playerNames) ? data.playerNames : [],
    status: data.status === "Completed" ? "Completed" : "Active",
    createdAt: toIso(data.createdAt),
    completedAt: data.completedAt ? toIso(data.completedAt) : undefined,
    finalStandings: Array.isArray(data.finalStandings) ? data.finalStandings : undefined,
    championPlayerIds: Array.isArray(data.championPlayerIds) ? data.championPlayerIds : undefined,
  };
}

export async function addTournament(input: AddTournamentData): Promise<string> {
  const context = await requireHousehold();
  const parsed = tournamentInputSchema.parse({ ...input, status: "Active" });
  const reference = householdCollection(context.householdId, "tournaments").doc();
  await reference.firestore.runTransaction(async (transaction) => {
    const games = await transaction.getAll(...parsed.gameIds.map((id) => householdCollection(context.householdId, "games").doc(id)));
    if (games.some((game) => !game.exists || game.get("archivedAt"))) throw new Error("A selected game is unavailable.");
    const players = await resolvePlayersInTransaction(
      transaction,
      context.householdId,
      parsed.playerNames.map((name, index) => ({ playerId: parsed.playerIds?.[index], name })),
    );
    transaction.create(reference, {
      name: parsed.name,
      gameIds: parsed.gameIds,
      playerIds: players.map((player) => player.playerId),
      playerNames: players.map((player) => player.name),
      status: "Active",
      createdBy: context.user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      archivedAt: null,
    });
  });
  revalidatePath("/tournaments");
  return reference.id;
}

export async function updateTournament(id: string, input: Partial<AddTournamentData>): Promise<void> {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "tournaments").doc(id);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("archivedAt")) throw new Error("Tournament not found.");
    if (current.get("status") === "Completed") throw new Error("A completed tournament is locked.");
    const parsed = tournamentInputSchema.parse({ ...current.data(), ...input, status: "Active" });
    const games = await transaction.getAll(...parsed.gameIds.map((gameId) => householdCollection(context.householdId, "games").doc(gameId)));
    if (games.some((game) => !game.exists || game.get("archivedAt"))) throw new Error("A selected game is unavailable.");
    const players = await resolvePlayersInTransaction(
      transaction,
      context.householdId,
      parsed.playerNames.map((name, index) => ({ playerId: parsed.playerIds?.[index], name })),
    );
    transaction.update(reference, {
      name: parsed.name,
      gameIds: parsed.gameIds,
      playerIds: players.map((player) => player.playerId),
      playerNames: players.map((player) => player.name),
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/", "layout");
}

export async function deleteTournament(id: string): Promise<void> {
  const context = await requireHousehold(["owner", "admin"]);
  const reference = householdCollection(context.householdId, "tournaments").doc(id);
  const current = await reference.get();
  if (!current.exists || current.get("archivedAt")) throw new Error("Tournament not found.");
  await reference.update({ archivedAt: FieldValue.serverTimestamp(), archivedBy: context.user.uid });
  revalidatePath("/tournaments");
}

export async function getTournaments(): Promise<Tournament[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "tournaments")
    .where("archivedAt", "==", null)
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return snapshot.docs.map(fromFirestore);
}

export async function getActiveTournaments(): Promise<Tournament[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "tournaments")
    .where("status", "==", "Active")
    .where("archivedAt", "==", null)
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return snapshot.docs.map(fromFirestore);
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  const context = await requireHousehold();
  const document = await householdCollection(context.householdId, "tournaments").doc(id).get();
  return document.exists && !document.get("archivedAt") ? fromFirestore(document) : null;
}

export async function completeTournamentAction(tournamentId: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const tournamentRef = householdCollection(context.householdId, "tournaments").doc(tournamentId);
  await tournamentRef.firestore.runTransaction(async (transaction) => {
    const tournament = await transaction.get(tournamentRef);
    if (!tournament.exists || tournament.get("archivedAt")) throw new Error("Tournament not found.");
    if (tournament.get("status") === "Completed") return;
    const sessions = await transaction.get(
      householdCollection(context.householdId, "playSessions")
        .where("tournamentId", "==", tournamentId)
        .where("archivedAt", "==", null),
    );
    const stats = new Map<string, { playerId: string; name: string; plays: number; wins: number; winRate: number }>();
    for (const playerId of tournament.get("playerIds") as string[]) {
      const index = (tournament.get("playerIds") as string[]).indexOf(playerId);
      stats.set(playerId, { playerId, name: (tournament.get("playerNames") as string[])[index] ?? "Player", plays: 0, wins: 0, winRate: 0 });
    }
    sessions.docs.forEach((session) => {
      (session.get("players") as Array<{ playerId: string; name: string; isWinner: boolean }>).forEach((player) => {
        const entry = stats.get(player.playerId);
        if (!entry) return;
        entry.plays += 1;
        if (player.isWinner) entry.wins += 1;
      });
    });
    const standings = [...stats.values()].map((entry) => ({ ...entry, winRate: entry.plays ? Math.round((entry.wins / entry.plays) * 100) : 0 }))
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
    const top = standings[0];
    const championPlayerIds = top && top.wins > 0
      ? standings.filter((entry) => entry.wins === top.wins && entry.winRate === top.winRate).map((entry) => entry.playerId)
      : [];
    transaction.update(tournamentRef, {
      status: "Completed",
      finalStandings: standings,
      championPlayerIds,
      finalizedSessionIds: sessions.docs.map((document) => document.id),
      completedAt: FieldValue.serverTimestamp(),
      completedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/", "layout");
}

export async function editTournamentAction(tournamentId: string, data: Omit<AddTournamentData, "status">) {
  await updateTournament(tournamentId, data);
}

export async function deleteTournamentAction(tournamentId: string) {
  await deleteTournament(tournamentId);
}
