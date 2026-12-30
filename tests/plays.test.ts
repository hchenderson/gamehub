import { describe, expect, it } from "vitest";
import { boxColors } from "@/lib/box-color";
import { playsByMonth, rankedPlayers, resultHeadline, standings } from "@/lib/calculations/plays";
import { draftFromSession, toPlaySession, toPlayUpdate, winnerKeys, type DraftPlayer, type PlayDraft } from "@/lib/play-draft";
import { suggestGames } from "@/lib/calculations/suggestions";
import { matchStandings } from "@/lib/calculations/tournaments";
import { playSessionInputSchema } from "@/schemas/domain";
import type { Game } from "@/services/game-service";
import type { PlaySession } from "@/services/play-session-service";

const player = (key: string, score = ""): DraftPlayer => ({ key, playerId: key, name: key, score, isWinner: false, placement: "", team: "", role: "", faction: "" });
const draft = (change: Partial<PlayDraft>): PlayDraft => ({ requestId: "7b1f6f0e-3f0a-4d53-9a57-0d8f0a1c2b3d", gameId: "g", players: [player("a", "10"), player("b", "7")], lowestWins: false, winnersChosen: false, cooperative: false, outcome: "", rounds: [], playTime: "45", playedAt: "", tournamentId: "", notes: "", ...change });
const session = (change: Partial<PlaySession>) => ({ id: "s", gameId: "g", gameNameSnapshot: "Moss", playedAt: "2026-03-05T12:00:00.000Z", playTime: 30, resultType: "competitive", cooperativeOutcome: null, rounds: [], players: [], ...change }) as unknown as PlaySession;

describe("play drafts", () => {
  it("works out winners, including ties, lowest score and no scores", () => {
    expect([...winnerKeys(draft({}))]).toEqual(["a"]);
    expect([...winnerKeys(draft({ lowestWins: true }))]).toEqual(["b"]);
    expect([...winnerKeys(draft({ players: [player("a", "5"), player("b", "5")] }))]).toEqual(["a", "b"]);
    expect(winnerKeys(draft({ players: [player("a"), player("b")] })).size).toBe(0);
  });
  it("leaves blank optional fields out and passes the server's own check", () => {
    const result = toPlaySession(draft({}));
    expect(Object.keys(result.players[0]!).sort()).toEqual(["isWinner", "name", "playerId", "score"]);
    expect(playSessionInputSchema.safeParse(result).success).toBe(true);
  });
  it("totals rounds and records each round's winner", () => {
    const result = toPlaySession(draft({ rounds: [
      { key: "1", label: "One", scores: { a: "3", b: "9" }, outcome: "" }, { key: "2", label: "Two", scores: { a: "4", b: "1" }, outcome: "" },
    ] }));
    expect(result.players.map((entry) => [entry.score, entry.isWinner])).toEqual([[7, false], [10, true]]);
    expect(result.rounds.map((round) => round.results.map((entry) => entry.isWinner))).toEqual([[false, true], [true, false]]);
    expect(playSessionInputSchema.safeParse(result).success).toBe(true);
  });
  it("makes a cooperative result shared", () => {
    const won = toPlaySession(draft({ cooperative: true, outcome: "win" }));
    expect(won.players.every((entry) => entry.isWinner)).toBe(true);
    expect(playSessionInputSchema.safeParse(won).success).toBe(true);
    const lost = toPlaySession(draft({ cooperative: true, outcome: "loss" }));
    expect(lost.players.some((entry) => entry.isWinner)).toBe(false);
    expect(playSessionInputSchema.safeParse(lost).success).toBe(true);
  });
});

describe("correcting a saved play", () => {
  const saved = session({
    notes: "Close one",
    players: [{ playerId: "a", name: "Ada", score: 10, isWinner: false, team: "Red" }, { playerId: "b", name: "Bo", score: 7, isWinner: true }],
    rounds: [{ label: "One", cooperativeOutcome: null, results: [{ playerIndex: 0, score: 4, isWinner: false }, { playerIndex: 1, score: 2, isWinner: true }] }],
  } as Partial<PlaySession>);

  it("changes nothing that wasn't edited", () => {
    const update = toPlayUpdate(draftFromSession(saved), saved, "Checking");
    expect(update.players).toEqual(saved.players);
    expect(update.rounds).toEqual(saved.rounds);
    expect(update.notes).toBe("Close one");
    expect(update).not.toHaveProperty("playedAt");
    expect(update).not.toHaveProperty("tournamentId");
    expect(update).not.toHaveProperty("clientRequestId");
  });
  it("clears notes and unlinks a tournament only when asked", () => {
    const linked = session({ ...saved, tournamentId: "cup" });
    const update = toPlayUpdate({ ...draftFromSession(linked), notes: "", tournamentId: "" }, linked, "Not part of the cup");
    expect(update.notes).toBe("");
    expect(update.tournamentId).toBeNull();
  });
  it("lets the winner follow a corrected score unless the winner was chosen by hand", () => {
    const plain = session({ players: [{ playerId: "a", name: "Ada", score: 3, isWinner: false }, { playerId: "b", name: "Bo", score: 9, isWinner: true }] });
    const opened = draftFromSession(plain);
    const fixed = { ...opened, players: opened.players.map((entry) => entry.key === "a" ? { ...entry, score: "12" } : entry) };
    expect([...winnerKeys(fixed)]).toEqual(["a"]);
    expect([...winnerKeys(draftFromSession({ ...plain, players: plain.players.map((entry) => ({ ...entry, isWinner: !entry.isWinner })) }))]).toEqual(["a"]);
    expect(draftFromSession(saved)).toMatchObject({ lowestWins: true, winnersChosen: false });
    const byHand = session({ players: [3, 9, 5].map((score, index) => ({ playerId: String(index), name: String(index), score, isWinner: index === 2 })) });
    expect(draftFromSession(byHand).winnersChosen).toBe(true);
  });
});

describe("play calculations", () => {
  const people = [{ playerId: "a", name: "Ada", score: 3, isWinner: false }, { playerId: "b", name: "Bo", score: 9, isWinner: true }];
  it("keeps the same month in different years apart", () => {
    const months = playsByMonth([session({}), session({ playedAt: "2025-03-05T12:00:00.000Z" })], 12, new Date("2026-03-20T00:00:00Z"));
    expect(months).toHaveLength(12);
    expect(months.at(-1)).toMatchObject({ key: "2026-03", plays: 1 });
    expect(months.reduce((total, month) => total + month.plays, 0)).toBe(1);
  });
  it("ranks people and names the result without reordering the record", () => {
    const play = session({ players: people });
    expect(standings([play, play])[0]).toMatchObject({ name: "Bo", wins: 2, plays: 2, winRate: 100 });
    expect(rankedPlayers(play.players).map((entry) => entry.name)).toEqual(["Bo", "Ada"]);
    expect(play.players[0]!.name).toBe("Ada");
    expect(resultHeadline(play, "Moss")).toBe("Bo won Moss");
    expect(resultHeadline(session({ resultType: "cooperative", cooperativeOutcome: "loss" }), "Moss")).toBe("The table lost to Moss");
  });
});

it("reads box colors as people type them", () => {
  expect(boxColors("Dark blue", "x").background).not.toBe(boxColors("blue", "x").background);
  expect(boxColors("", "Moss")).toEqual(boxColors("", "Moss"));
  expect(boxColors("white", "x").ink).toBe("#17231d");
});

it("scores tournament matches and counts a draw", () => {
  const match = (id: string, playerIds: string[], scores: Record<string, number>, winnerId: string | null) => ({ id, round: 1, label: id, playerIds, sourceMatchIds: [], status: "completed" as const, scores, winnerId });
  const table = matchStandings({ playerIds: ["a", "b"], playerNames: ["Ada", "Bo"], matches: [match("1", ["a", "b"], { a: 5, b: 3 }, "a"), match("2", ["a", "b"], { a: 4, b: 4 }, null), match("bye", ["a"], {}, "a")] });
  expect(table.map((row) => [row.name, row.points, row.plays, row.scoreDifferential])).toEqual([["Ada", 4, 2, 2], ["Bo", 1, 2, -2]]);
});

it("suggests every game that can be started in the time available", () => {
  const game = (id: string, change = {}) => ({ id, name: id, minPlayers: 2, maxPlayers: 4, minTime: 15, maxTime: 20, gameMechanic: "Dice", collectionStatus: "owned", availability: "available", kind: "base", isFavorite: false, ...change }) as unknown as Game;
  const criteria = { players: 3, minutes: 90, mechanic: "", favoritesOnly: false, order: "least-recent" as const };
  const result = suggestGames([game("recent"), game("never"), game("long", { minTime: 120 }), game("duel", { maxPlayers: 2 }), game("lent", { availability: "loaned" })], new Map([["recent", "2026-01-01"]]), criteria);
  expect(result.map((entry) => entry.id)).toEqual(["never", "recent"]);
});
