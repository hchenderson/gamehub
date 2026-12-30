"use server";

import { toLettering } from "@/lib/lettering";
import { Timestamp } from "firebase-admin/firestore";
import { requireHousehold, requireUser } from "@/server/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import type { Game } from "@/services/game-service";
import type { PlaySession } from "@/services/play-session-service";

/** Omit `days` to include every recorded play. */
interface StatisticsOptions { scope?: "household" | "personal"; days?: number }

async function allDocuments(query: FirebaseFirestore.Query, pageSize = 500) {
  const documents: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    const page = await (cursor ? query.startAfter(cursor) : query).limit(pageSize).get();
    documents.push(...page.docs);
    if (page.size < pageSize) break;
    cursor = page.docs.at(-1);
  }
  return documents;
}

function toIso(value: unknown) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date(0).toISOString();
}

export async function getStatisticsData(options: StatisticsOptions = {}) {
  const user = await requireUser();
  const context = await requireHousehold();
  const days = options.days === undefined ? null : Math.min(Math.max(Number(options.days), 7), 3_650);
  const cutoff = days === null ? null : Timestamp.fromMillis(Date.now() - days * 24 * 60 * 60 * 1_000);
  const db = getAdminDb();
  const householdIds = options.scope === "personal"
    ? (await db.collection("users").doc(user.uid).collection("memberships").get()).docs.filter((document) => !document.get("archivedAt")).map((document) => document.id)
    : [context.householdId];
  const personal = options.scope === "personal";
  const bundles = await Promise.all(householdIds.map(async (householdId) => {
    const gameQuery = db.collection("households").doc(householdId).collection("games").where("archivedAt", "==", null).orderBy("name");
    const activeSessions = db.collection("households").doc(householdId).collection("playSessions").where("archivedAt", "==", null);
    const sessionQuery = (cutoff ? activeSessions.where("playedAt", ">=", cutoff) : activeSessions).orderBy("playedAt", "desc");
    const [household, games, sessions, ownPlayers] = await Promise.all([
      db.collection("households").doc(householdId).get(),
      allDocuments(gameQuery),
      allDocuments(sessionQuery),
      personal ? db.collection("households").doc(householdId).collection("players").where("linkedUserId", "==", user.uid).get() : null,
    ]);
    // Plays logged before someone claimed their name carry only the player ID, not the account.
    const ownPlayerIds = new Set(ownPlayers?.docs.map((document) => document.id));
    const isMe = (player: PlaySession["players"][number]) => player.userId === user.uid || ownPlayerIds.has(player.playerId);
    const gameRows = games.map((document) => ({
      id: personal ? `${householdId}:${document.id}` : document.id,
      sourceGameId: document.id,
      householdId,
      householdName: String(household.get("name") ?? "Household"),
      name: String(document.get("name") ?? "Unknown Game"),
      gameMechanic: String(document.get("gameMechanic") ?? ""),
      boxColor: String(document.get("boxColor") ?? ""),
      lettering: toLettering(document.get("lettering")),
      minPlayers: Number(document.get("minPlayers") ?? 1), maxPlayers: Number(document.get("maxPlayers") ?? 1),
      minTime: Number(document.get("minTime") ?? 1), maxTime: Number(document.get("maxTime") ?? 1),
      isFavorite: document.get("isFavorite") === true,
      description: String(document.get("description") ?? ""), categories: document.get("categories") ?? [], tags: document.get("tags") ?? [],
      collectionStatus: document.get("collectionStatus") ?? "owned", availability: document.get("availability") ?? "available", kind: document.get("kind") ?? "base",
      parentGameId: document.get("parentGameId") ?? null, imageUrl: String(document.get("imageUrl") ?? ""), bggId: String(document.get("bggId") ?? ""), yearPublished: document.get("yearPublished") ?? null,
    })) as Array<Game & { sourceGameId: string; householdId: string; householdName: string }>;
    const sessionRows = sessions
      .map((document) => ({
        id: personal ? `${householdId}:${document.id}` : document.id, sourceSessionId: document.id, householdId, householdName: String(household.get("name") ?? "Household"),
        gameId: personal ? `${householdId}:${String(document.get("gameId"))}` : String(document.get("gameId")), gameNameSnapshot: String(document.get("gameNameSnapshot") ?? "Unknown Game"),
        playTime: Number(document.get("playTime") ?? 0), players: document.get("players") ?? [], tournamentId: document.get("tournamentId") ?? undefined,
        notes: document.get("notes") ?? undefined, playedAt: toIso(document.get("playedAt")), updatedAt: document.get("updatedAt") ? toIso(document.get("updatedAt")) : undefined,
        resultType: document.get("resultType") === "cooperative" ? "cooperative" : "competitive", cooperativeOutcome: document.get("cooperativeOutcome") ?? null, rounds: document.get("rounds") ?? [],
        canEdit: !personal && (["owner", "admin"].includes(context.role) || document.get("createdBy") === user.uid),
      })) as Array<PlaySession & { sourceSessionId: string; householdId: string; householdName: string }>;
    return { games: gameRows, sessions: personal ? sessionRows.filter((session) => session.players.some(isMe)) : sessionRows,
      wins: sessionRows.filter((session) => session.players.some((player) => player.isWinner && (!personal || isMe(player)))).length };
  }));
  const games = bundles.flatMap((bundle) => bundle.games);
  const sessions = bundles.flatMap((bundle) => bundle.sessions).sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  const wins = bundles.reduce((total, bundle) => total + bundle.wins, 0);
  const activeDays = [...new Set(sessions.map((session) => session.playedAt.slice(0, 10)))].sort().reverse();
  let streak = 0;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1_000).toISOString().slice(0, 10);
  if (activeDays[0] === today || activeDays[0] === yesterday) {
    let cursor = new Date(`${activeDays[0]}T00:00:00Z`);
    for (const day of activeDays) {
      if (day !== cursor.toISOString().slice(0, 10)) break;
      streak += 1;
      cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1_000);
    }
  }
  return { games, sessions, wins, winRate: sessions.length ? Math.round((wins / sessions.length) * 100) : 0, streak, scope: options.scope ?? "household", days, householdCount: householdIds.length };
}
