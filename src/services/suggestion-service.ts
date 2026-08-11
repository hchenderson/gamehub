"use server";

import { getGames } from "./game-service";
import { getPlaySessions } from "./play-session-service";

export async function getSuggestionData() {
  const [games, sessions] = await Promise.all([getGames(), getPlaySessions()]);
  return { games, sessions };
}
