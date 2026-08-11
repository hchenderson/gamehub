import { describe, expect, it } from "vitest";
import {
  gameInputSchema,
  inviteCodeSchema,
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
});
