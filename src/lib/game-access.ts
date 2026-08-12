export interface GameAccessRecord {
  archivedAt?: unknown;
  ownershipScope?: unknown;
  ownerUserId?: unknown;
  ownerDisplayName?: unknown;
  collectionStatus?: unknown;
  availability?: unknown;
}

export interface PlayerIdentityRecord {
  userId?: string;
}

export function getGameOwnershipScope(game: GameAccessRecord): "household" | "personal" {
  return game.ownershipScope === "personal" ? "personal" : "household";
}

export function getGameOwnerName(game: GameAccessRecord): string {
  const name = typeof game.ownerDisplayName === "string" ? game.ownerDisplayName.trim() : "";
  return name || "the owner";
}

export function getGamePlayRestriction(game: GameAccessRecord): string | null {
  if (game.archivedAt) return "This game has been archived.";
  if (game.collectionStatus === "wishlist") return "Wishlist games cannot be logged until they are acquired.";
  if (game.availability === "loaned") return "This game is currently loaned out.";
  if (game.availability === "unavailable") return "This game is currently unavailable.";
  if (getGameOwnershipScope(game) === "personal" && typeof game.ownerUserId !== "string") {
    return "This personal game is missing an owner. A household administrator must repair its ownership before it can be played.";
  }
  return null;
}

export function personalGameOwnerIsPresent(game: GameAccessRecord, players: PlayerIdentityRecord[]): boolean {
  if (getGameOwnershipScope(game) !== "personal") return true;
  if (typeof game.ownerUserId !== "string" || !game.ownerUserId) return false;
  return players.some((player) => player.userId === game.ownerUserId);
}

export function assertGameCanBePlayed(game: GameAccessRecord, players: PlayerIdentityRecord[]): void {
  const restriction = getGamePlayRestriction(game);
  if (restriction) throw new Error(restriction);
  if (!personalGameOwnerIsPresent(game, players)) {
    throw new Error(`This is ${getGameOwnerName(game)}'s personal game. Their linked household player must be included in the session.`);
  }
}
