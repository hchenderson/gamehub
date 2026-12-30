import type { Game } from "@/services/game-service";

export interface SuggestionCriteria { players: number; minutes: number; mechanic: string; favoritesOnly: boolean; order: "least-recent" | "most-recent" }

/** Playable base games that suit the group and can be started in the time available. */
export function suggestGames(games: Game[], lastPlayed: Map<string, string>, criteria: SuggestionCriteria) {
  const mechanic = criteria.mechanic.trim().toLocaleLowerCase();
  const played = (game: Game) => lastPlayed.get(game.id) ?? "";
  return games.filter((game) => game.collectionStatus !== "wishlist" && game.availability === "available" && game.kind === "base"
    && game.minPlayers <= criteria.players && game.maxPlayers >= criteria.players
    && game.minTime <= criteria.minutes
    && game.gameMechanic.toLocaleLowerCase().includes(mechanic)
    && (!criteria.favoritesOnly || game.isFavorite),
  ).sort((a, b) => (criteria.order === "least-recent" ? played(a).localeCompare(played(b)) : played(b).localeCompare(played(a))) || a.name.localeCompare(b.name));
}
