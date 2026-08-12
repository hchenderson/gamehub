import { describe, expect, it } from "vitest";
import {
  gameInputSchema,
  gameNightInputSchema,
  inviteCodeSchema,
  notificationPreferencesSchema,
  playerMergeSchema,
  playSessionInputSchema,
  tournamentInputSchema,
} from "@/schemas/domain";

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
});
