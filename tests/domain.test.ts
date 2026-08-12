import { describe, expect, it } from "vitest";
import {
  gameInputSchema,
  gameNightInputSchema,
  gameLoanInputSchema,
  inviteCodeSchema,
  notificationPreferencesSchema,
  playerMergeSchema,
  playSessionInputSchema,
  tournamentInputSchema,
} from "@/schemas/domain";
import { assertGameCanBePlayed, getGamePlayRestriction, personalGameOwnerIsPresent } from "@/lib/game-access";

describe("domain validation", () => {
  it("normalizes and accepts a valid game", () => {
    const game = gameInputSchema.parse({
      name: "  Azul ", gameMechanic: "Drafting", boxColor: "Blue",
      minPlayers: "2", maxPlayers: "4", minTime: "30", maxTime: "45", isFavorite: true,
    });
    expect(game.name).toBe("Azul");
    expect(game.minPlayers).toBe(2);
  });

  it("rejects inverted game ranges", () => {
    expect(() => gameInputSchema.parse({
      name: "Game", gameMechanic: "Cards", boxColor: "Red",
      minPlayers: 5, maxPlayers: 2, minTime: 60, maxTime: 30, isFavorite: false,
    })).toThrow();
  });

  it("requires a winner and unique session players", () => {
    const base = { gameId: "game", playTime: 60 };
    expect(() => playSessionInputSchema.parse({ ...base, players: [{ name: "Alex", score: 1, isWinner: false }] })).toThrow();
    expect(() => playSessionInputSchema.parse({ ...base, players: [
      { name: "Alex", score: 2, isWinner: true },
      { name: " alex ", score: 1, isWinner: false },
    ] })).toThrow();
  });

  it("requires enough tournament participants", () => {
    expect(() => tournamentInputSchema.parse({ name: "Final", gameIds: ["game"], playerNames: ["Only one"] })).toThrow();
  });

  it("normalizes invite codes", () => {
    expect(inviteCodeSchema.parse("abcd1234")).toBe("ABCD1234");
  });

  it("fills production-safe game metadata defaults", () => {
    const game = gameInputSchema.parse({ name: "Azul", gameMechanic: "Drafting", boxColor: "Blue", minPlayers: 2, maxPlayers: 4, minTime: 30, maxTime: 45, isFavorite: false });
    expect(game.collectionStatus).toBe("owned");
    expect(game.availability).toBe("available");
    expect(game.tags).toEqual([]);
    expect(game.ownershipScope).toBe("household");
  });

  it("restricts remote media to web URLs and parent links to expansions", () => {
    const base = { name: "Azul", gameMechanic: "Drafting", boxColor: "Blue", minPlayers: 2, maxPlayers: 4, minTime: 30, maxTime: 45, isFavorite: false };
    expect(() => gameInputSchema.parse({ ...base, imageUrl: "javascript:alert(1)" })).toThrow();
    expect(() => gameInputSchema.parse({ ...base, parentGameId: "parent" })).toThrow();
    expect(gameInputSchema.parse({ ...base, name: "Expansion", kind: "expansion", parentGameId: "parent" }).parentGameId).toBe("parent");
  });

  it("validates game nights and identity merges", () => {
    expect(gameNightInputSchema.parse({ title: "Friday", startsAt: "2030-01-01T19:00:00Z", durationMinutes: 180 }).startsAt).toBeInstanceOf(Date);
    expect(() => playerMergeSchema.parse({ sourcePlayerId: "same", targetPlayerId: "same" })).toThrow();
  });

  it("defaults notification preferences conservatively", () => {
    expect(notificationPreferencesSchema.parse({})).toMatchObject({ inApp: true, email: false, push: false });
  });

  it("requires a linked owner identity for personal game plays", () => {
    const game = { ownershipScope: "personal", ownerUserId: "owner", ownerDisplayName: "Alex", availability: "available", collectionStatus: "owned" };
    expect(personalGameOwnerIsPresent(game, [{ userId: "friend" }])).toBe(false);
    expect(personalGameOwnerIsPresent(game, [{ userId: "owner" }])).toBe(true);
    expect(() => assertGameCanBePlayed(game, [{ userId: "friend" }])).toThrow(/Alex/);
    expect(() => assertGameCanBePlayed(game, [{ userId: "owner" }])).not.toThrow();
  });

  it("prevents unavailable collection entries from being logged", () => {
    expect(getGamePlayRestriction({ collectionStatus: "wishlist", availability: "available" })).toMatch(/Wishlist/);
    expect(getGamePlayRestriction({ collectionStatus: "owned", availability: "loaned" })).toMatch(/loaned/);
    expect(() => assertGameCanBePlayed({ collectionStatus: "owned", availability: "unavailable" }, [])).toThrow(/unavailable/);
  });

  it("validates cooperative and multi-round sessions", () => {
    const cooperative = playSessionInputSchema.parse({
      gameId: "game",
      playTime: 90,
      resultType: "cooperative",
      cooperativeOutcome: "loss",
      players: [{ name: "Alex", score: 7, isWinner: false }, { name: "Sam", score: 4, isWinner: false }],
      rounds: [{ label: "Scenario 1", cooperativeOutcome: "loss", results: [{ playerIndex: 0, score: 7, isWinner: false }, { playerIndex: 1, score: 4, isWinner: false }] }],
    });
    expect(cooperative.rounds).toHaveLength(1);
    expect(() => playSessionInputSchema.parse({ ...cooperative, rounds: [{ ...cooperative.rounds[0], results: [{ playerIndex: 0, score: 7, isWinner: false }] }] })).toThrow(/Every session player/);
  });

  it("validates lending records and optional due dates", () => {
    const loan = gameLoanInputSchema.parse({ borrowerName: "Taylor", dueAt: "2030-01-01", notes: "Sleeved copy" });
    expect(loan.dueAt).toBeInstanceOf(Date);
    expect(loan.borrowerUserId).toBeNull();
  });
});
