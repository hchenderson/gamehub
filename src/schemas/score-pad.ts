import { z } from "zod";

const id = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const amount = z.number().finite().min(-1_000_000).max(1_000_000);
const factor = z.number().finite().min(-100).max(100);

/**
 * One line on the pad.
 * - points: a typed number. Every `per` of them is worth `points`, which is negative for a penalty.
 * - bonus: a tick worth `points`. `onlyOne` means a single player can hold it.
 * - multiplier: multiplies the sheet by `points` when ticked, or by the number typed when `points` is null.
 * - auto: `points` added on its own once the lines in `of` (or everything, when empty) add up to `reach`.
 */
export const scoreRowSchema = z.object({
  id,
  label: z.string().trim().min(1, "Give every line a name").max(40),
  kind: z.enum(["points", "bonus", "multiplier", "auto"]),
  when: z.enum(["round", "end"]).default("round"),
  points: amount.nullable(),
  per: z.number().int().min(1).max(1_000).default(1),
  onlyOne: z.boolean().default(false),
  reach: amount.default(0),
  of: z.array(id).max(40).default([]),
  /** Added after multipliers, so it is never doubled. */
  unmultiplied: z.boolean().default(false),
});

export const scoreSettingsSchema = z.object({
  scoring: z.enum(["players", "teams", "shared"]).default("players"),
  lowestWins: z.boolean().default(false),
  rounds: z.enum(["none", "open", "fixed"]).default("open"),
  roundCount: z.number().int().min(1, "Set at least 1 round").max(99, "A game can have up to 99 rounds").default(5),
  roundName: z.string().trim().min(1, "Say what a round is called").max(20).default("Round"),
  /** What each round counts for, in order. Rounds past the end count once. */
  roundMultipliers: z.array(factor).max(99).default([]),
  start: amount.default(0),
  target: amount.nullable().default(null),
  rows: z.array(scoreRowSchema).min(1, "Add at least one line to score").max(40, "A score pad can have up to 40 lines"),
}).superRefine((value, context) => {
  if (new Set(value.rows.map((row) => row.id)).size !== value.rows.length) context.addIssue({ code: z.ZodIssueCode.custom, message: "Every line needs its own ID", path: ["rows"] });
  value.rows.forEach((row, index) => {
    if (row.points === null && row.kind !== "multiplier") context.addIssue({ code: z.ZodIssueCode.custom, message: `Say how many points ${row.label} is worth`, path: ["rows", index, "points"] });
  });
  if (value.rows.every((row) => row.kind === "auto" || row.kind === "multiplier")) context.addIssue({ code: z.ZodIssueCode.custom, message: "Add at least one line of points or a bonus", path: ["rows"] });
});

export const scoreTemplateSchema = z.object({
  name: z.string().trim().min(1, "Name this template").max(80),
  gameId: z.string().trim().min(1).max(128).regex(/^[^/]+$/).nullable().default(null),
  settings: scoreSettingsSchema,
});

const cellsSchema = z.record(id, z.record(id, z.union([amount, z.boolean()])));

export const liveScoreSchema = z.object({
  gameId: z.string().trim().min(1).max(128).regex(/^[^/]+$/),
  settings: scoreSettingsSchema,
  players: z.array(z.object({ key: id, playerId: z.string().trim().min(1).max(128).optional(), name: z.string().trim().min(1).max(80) })).min(1, "Add at least one player").max(40),
  /** The columns: one per player, one per team, or one for the whole table. */
  seats: z.array(z.object({ id, name: z.string().trim().min(1, "Name every team").max(40), players: z.array(id).max(40) })).min(1).max(40),
  rounds: z.array(z.object({ id, multiplier: factor.default(1), cells: cellsSchema })).max(99),
  end: cellsSchema,
  startedAt: z.string().datetime(),
  /** Minutes from earlier sittings. The current one began at `resumedAt`, which is null while the game is put away. */
  playedMinutes: z.number().min(0).max(100_000).default(0),
  resumedAt: z.string().datetime().nullable().default(null),
}).superRefine((value, context) => {
  const seated = value.seats.flatMap((seat) => seat.players).sort().join();
  if (seated !== value.players.map((player) => player.key).sort().join()) context.addIssue({ code: z.ZodIssueCode.custom, message: "Every player needs exactly one place on the pad", path: ["seats"] });
});

export type ScoreRow = z.infer<typeof scoreRowSchema>;
export type ScoreSettings = z.infer<typeof scoreSettingsSchema>;
export type ScoreTemplateInput = z.infer<typeof scoreTemplateSchema>;
export type LiveScore = z.infer<typeof liveScoreSchema>;
export type ScoreCells = z.infer<typeof cellsSchema>;
export type ScoreRound = LiveScore["rounds"][number];
export type Seat = LiveScore["seats"][number];
