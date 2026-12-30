import { describe, expect, it } from "vitest";
import { pressKey } from "@/components/score/keypad";
import { toPlaySession, winnerKeys } from "@/lib/play-draft";
import { changeSettings, finishedSeats, leadingSeats, mergeLiveScores, minutesPlayed, newRound, putAway, readEntry, scoreSeat, seatPlayers, setCell, startingRounds, STARTERS, toPlayDraft } from "@/lib/score-pad";
import { playSessionInputSchema } from "@/schemas/domain";
import { liveScoreSchema, scoreSettingsSchema, type LiveScore, type ScoreRow, type ScoreSettings } from "@/schemas/score-pad";

const START = Date.parse("2026-01-01T18:00:00.000Z");
const at = (minutes: number) => START + minutes * 60_000;
const players = [{ key: "ada", playerId: "ada", name: "Ada" }, { key: "theo", playerId: "theo", name: "Theo" }];
const row = (id: string, change: Partial<ScoreRow> = {}): ScoreRow => ({ id, label: id, kind: "points", when: "round", points: 1, per: 1, onlyOne: false, reach: 0, of: [], unmultiplied: false, ...change });
const settings = (change: Partial<ScoreSettings>): ScoreSettings => scoreSettingsSchema.parse({ rows: [row("points")], ...change });
const game = (rules: ScoreSettings, change: Partial<LiveScore> = {}): LiveScore => ({ gameId: "g", settings: rules, players, seats: seatPlayers(rules.scoring, players), rounds: startingRounds(rules), end: {}, startedAt: new Date(START).toISOString(), playedMinutes: 0, resumedAt: new Date(START).toISOString(), ...change });
const round = (id: string, cells: LiveScore["end"], multiplier = 1) => ({ id, multiplier, cells });

describe("working out a score", () => {
  it("applies points per item, bonuses, penalties and multipliers in order", () => {
    const rules = settings({ rows: [row("coins", { per: 3, points: 2 }), row("out", { kind: "bonus", points: 25, unmultiplied: true }), row("double", { kind: "multiplier", points: 2 }), row("left", { points: -5 })] });
    const live = game(rules, { rounds: [round("r1", { coins: { ada: 10, theo: 2 }, out: { ada: true }, double: { ada: true }, left: { ada: 1, theo: 2 } }, 3)] });
    // Ada: (3×2 − 5) × 2 × 3 + 25. Theo: (0 − 10) × 3.
    expect(scoreSeat(live, "ada")).toMatchObject({ rounds: [31], end: 0, total: 31 });
    expect(scoreSeat(live, "theo").total).toBe(-30);
  });

  it("gives an automatic bonus from chosen lines only, and never doubles it", () => {
    const rules = settings({ rounds: "none", rows: [row("ones"), row("twos"), row("chance"), row("upper", { kind: "auto", points: 35, reach: 63, of: ["ones", "twos"], unmultiplied: true })] });
    expect(scoreSeat(game(rules, { end: { ones: { ada: 60 }, chance: { ada: 30 } } }), "ada").total).toBe(90);
    const earned = scoreSeat(game(rules, { end: { ones: { ada: 60 }, twos: { ada: 3 } } }), "ada");
    expect([earned.total, [...earned.earned.end]]).toEqual([98, ["upper"]]);
  });

  it("counts lines from every round, and typed multipliers, at the end of the game", () => {
    const rules = settings({ start: 10, rows: [row("tricks"), row("many", { kind: "auto", when: "end", points: 20, reach: 7, of: ["tricks"], unmultiplied: true }), row("final", { kind: "multiplier", when: "end", points: null })] });
    const live = game(rules, { rounds: [round("r1", { tricks: { ada: 4 } }), round("r2", { tricks: { ada: 3 } })], end: { final: { ada: 1.5 } } });
    expect(scoreSeat(live, "ada")).toMatchObject({ rounds: [4, 3], total: 45.5, end: 38.5 });
  });

  it("finds the leader, ties and the finishing score, including counting down", () => {
    const up = game(settings({ target: 100 }), { rounds: [round("r1", { points: { ada: 100, theo: 90 } })] });
    expect([[...leadingSeats(up)], finishedSeats(up).map((seat) => seat.id)]).toEqual([["ada"], ["ada"]]);
    expect(leadingSeats(game(settings({}))).size).toBe(0);
    const down = game(settings({ start: 501, target: 0, lowestWins: true, rows: [row("points", { points: -1 })] }), { rounds: [round("r1", { points: { ada: 501, theo: 60 } })] });
    expect([[...leadingSeats(down)], finishedSeats(down).map((seat) => seat.id), scoreSeat(down, "theo").total]).toEqual([["ada"], ["ada"], 441]);
  });

  it("lets only one player hold an exclusive bonus", () => {
    const longest = row("longest", { kind: "bonus", points: 2, onlyOne: true });
    expect(setCell(setCell({}, longest, "ada", true), longest, "theo", true)).toEqual({ longest: { theo: true } });
  });
});

describe("the keypad", () => {
  it("replaces, adds, deletes and switches sign", () => {
    expect(pressKey("12", "7", true, 12)).toBe("7");
    expect(["plus", "7"].reduce((text, key) => pressKey(text, key, false, 0), "12")).toBe("12+7");
    expect(pressKey("12+7", "sign", false, 0)).toBe("12-7");
    expect(pressKey("12-7", "sign", false, 0)).toBe("12+7");
    expect(pressKey("5", "sign", true, 5)).toBe("-5");
    expect(pressKey("-5", "sign", false, 0)).toBe("5");
    expect(pressKey("4", "-1", false, 4)).toBe("3");
    expect(["12+7", "12+", "-5", "-", "", "1.5+1"].map(readEntry)).toEqual([19, 12, -5, undefined, undefined, 2.5]);
  });
});

describe("a game under way", () => {
  it("keeps scores when the rules change and only drops empty rounds", () => {
    const live = game(settings({ rounds: "fixed", roundCount: 4 }), { rounds: [round("r1", { points: { ada: 5 } }), round("r2", { points: { ada: 6 } }), round("r3", {}), round("r4", {})] });
    const changed = changeSettings(live, settings({ rounds: "fixed", roundCount: 1, roundMultipliers: [1, 2] }));
    expect(changed.rounds.map((entry) => [entry.id, entry.multiplier])).toEqual([["r1", 1], ["r2", 2]]);
    expect(scoreSeat(changed, "ada").total).toBe(17);
  });

  it("stops the clock while the game is put away", () => {
    const away = putAway(game(settings({})), 60, at(40));
    expect([away.resumedAt, minutesPlayed(away, 60, at(5_000))]).toEqual([null, 40]);
    const back = { ...away, resumedAt: new Date(at(5_000)).toISOString() };
    expect(minutesPlayed(back, 60, at(5_020))).toBe(60);
    expect(minutesPlayed(back, 60, at(9_000))).toBe(100);
  });

  it("merges two phones box by box, keeping this phone's entry when both filled the same one", () => {
    const base = game(settings({}), { rounds: [round("r1", { points: { ada: 1 } }), round("r2", {})] });
    const mine = { ...base, rounds: [round("r1", { points: { ada: 1, theo: 2 } }), round("r2", { points: { ada: 8 } }), newRound(base.settings, base.rounds)] };
    const theirs = { ...base, rounds: [round("r1", {}), round("r2", { points: { ada: 9, theo: 4 } }, 2), round("r3", { points: { theo: 7 } })], playedMinutes: 9 };
    const merged = mergeLiveScores(base, mine, theirs);
    expect(merged.rounds).toEqual([round("r1", { points: { theo: 2 } }), round("r2", { points: { ada: 8, theo: 4 } }, 2), round("r3", { points: { theo: 7 } })]);
    expect(merged.playedMinutes).toBe(9);
    expect(mergeLiveScores(base, base, { ...base, rounds: [base.rounds[0]!] }).rounds).toHaveLength(1);
  });
});

describe("finishing a game", () => {
  it("logs a play whose rounds add up to the final scores", () => {
    const rules = settings({ start: 5, rows: [row("points"), row("bonus", { when: "end", kind: "bonus", points: 10 })] });
    const draft = toPlayDraft(game(rules, { rounds: [round("r1", { points: { ada: 3, theo: 9 } }), round("r2", {})], end: { bonus: { ada: true } } }), crypto.randomUUID(), 60, at(47));
    const play = playSessionInputSchema.parse(toPlaySession(draft));
    expect(play.playTime).toBe(47);
    expect(play.players.map((player) => [player.name, player.score, player.isWinner])).toEqual([["Ada", 18, true], ["Theo", 14, false]]);
    expect(play.rounds.map((entry) => [entry.label, entry.results.map((result) => result.score)])).toEqual([["Round 1", [3, 9]], ["End of game", [15, 5]]]);
  });

  it("gives everyone on a team the team's score and win", () => {
    const seats = [{ id: "team1", name: "Red", players: ["ada", "june"] }, { id: "team2", name: "Blue", players: ["theo"] }];
    const live = game(settings({ scoring: "teams" }), { players: [...players, { key: "june", playerId: "june", name: "June" }], seats, rounds: [round("r1", { points: { team1: 50, team2: 20 } })] });
    const play = playSessionInputSchema.parse(toPlaySession(toPlayDraft(live, crypto.randomUUID(), 60, at(30))));
    expect(play.players.map((player) => [player.name, player.team, player.score, player.isWinner])).toEqual([["Ada", "Red", 50, true], ["Theo", "Blue", 20, false], ["June", "Red", 50, true]]);
  });

  it("logs a shared score as a team result", () => {
    const draft = toPlayDraft(game(settings({ scoring: "shared" }), { rounds: [round("r1", { points: { table: 12 } })] }), crypto.randomUUID(), 60, at(30));
    const play = playSessionInputSchema.parse(toPlaySession({ ...draft, outcome: "win" }));
    expect([play.resultType, play.rounds, play.players.map((player) => player.score)]).toEqual(["cooperative", [], [12, 12]]);
  });

  it("accepts every starting pad, played through", () => {
    for (const starter of STARTERS) {
      const rules = scoreSettingsSchema.parse(starter.settings);
      const first = rules.rows.find((entry) => entry.kind === "points")!;
      const seats = seatPlayers(rules.scoring, players);
      const cells = { [first.id]: Object.fromEntries(seats.map((seat, index) => [seat.id, index + 1])) };
      const live = liveScoreSchema.parse(game(rules, { seats, ...(rules.rounds === "none" ? { end: cells } : { rounds: startingRounds(rules).map((entry) => ({ ...entry, cells })) }) }));
      const draft = { ...toPlayDraft(live, crypto.randomUUID(), 60, at(30)), outcome: "win" as const };
      expect(winnerKeys(draft).size, starter.name).toBeGreaterThan(0);
      expect(playSessionInputSchema.safeParse(toPlaySession(draft)).success, starter.name).toBe(true);
    }
  });
});

describe("checking a pad", () => {
  it("explains what is missing", () => {
    const problem = (rows: ScoreRow[]) => scoreSettingsSchema.safeParse({ rows }).error?.issues[0]?.message;
    expect(problem([row("a", { label: " " })])).toBe("Give every line a name");
    expect(problem([row("a", { kind: "multiplier", points: 2 })])).toBe("Add at least one line of points or a bonus");
    expect(liveScoreSchema.safeParse({ ...game(settings({})), seats: [{ id: "ada", name: "Ada", players: ["ada"] }] }).success).toBe(false);
  });
});
