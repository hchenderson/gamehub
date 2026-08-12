"use server";

import { Timestamp } from "firebase-admin/firestore";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { getGames } from "./game-service";

export async function getSuggestionData() {
  const [context, games] = await Promise.all([requireHousehold(), getGames()]);
  const remainingGameIds = new Set(games.map((game) => game.id));
  const lastPlayed: Array<{ gameId: string; playedAt: string }> = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;

  while (remainingGameIds.size > 0) {
    let query = householdCollection(context.householdId, "playSessions")
      .where("archivedAt", "==", null)
      .orderBy("playedAt", "desc")
      .select("gameId", "playedAt")
      .limit(500);
    if (cursor) query = query.startAfter(cursor);

    const snapshot = await query.get();
    for (const document of snapshot.docs) {
      const gameId = String(document.get("gameId"));
      if (!remainingGameIds.has(gameId)) continue;
      const playedAt = document.get("playedAt");
      if (!(playedAt instanceof Timestamp)) continue;
      lastPlayed.push({ gameId, playedAt: playedAt.toDate().toISOString() });
      remainingGameIds.delete(gameId);
    }
    if (snapshot.size < 500) break;
    cursor = snapshot.docs.at(-1);
  }

  return { games, sessions: lastPlayed };
}
