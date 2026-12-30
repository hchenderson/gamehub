import { LETTERING_IDS } from "@/lib/lettering";
import { z } from "zod";

const trimmedText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

const webUrl = z.string().trim().url().refine((value) => /^https?:\/\//i.test(value), "Use an HTTP or HTTPS URL");

export const householdNameSchema = trimmedText("Household name", 80);

export const householdCreateSchema = z.object({
  name: householdNameSchema,
});

export const householdUpdateSchema = householdCreateSchema;

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{8}$/, "Enter a valid 8-character invite code");

export const gameInputSchema = z
  .object({
    name: trimmedText("Game name", 120),
    gameMechanic: trimmedText("Game mechanic", 120),
    boxColor: z.string().trim().max(60, "Box color is too long").default(""),
    lettering: z.enum(LETTERING_IDS).default("bold"),
    minPlayers: z.coerce.number().int().min(1).max(100),
    maxPlayers: z.coerce.number().int().min(1).max(100),
    minTime: z.coerce.number().int().min(1).max(10_080),
    maxTime: z.coerce.number().int().min(1).max(10_080),
    isFavorite: z.boolean().default(false),
    description: z.string().trim().max(4_000).default(""),
    categories: z.array(trimmedText("Category", 60)).max(20).default([]),
    tags: z.array(trimmedText("Tag", 40)).max(30).default([]),
    ownershipScope: z.enum(["household", "personal"]).default("household"),
    collectionStatus: z.enum(["owned", "wishlist", "borrowed"]).default("owned"),
    availability: z.enum(["available", "loaned", "unavailable"]).default("available"),
    kind: z.enum(["base", "expansion"]).default("base"),
    parentGameId: z.string().trim().min(1).max(128).nullable().optional(),
    imageUrl: z.union([webUrl, z.literal("")]).default(""),
    bggId: z.union([z.string().trim().regex(/^\d+$/, "BoardGameGeek ID must be numeric"), z.literal("")]).default(""),
    yearPublished: z.coerce.number().int().min(1800).max(new Date().getFullYear() + 5).nullable().default(null),
  })
  .refine((value) => value.maxPlayers >= value.minPlayers, {
    message: "Maximum players must be at least the minimum players",
    path: ["maxPlayers"],
  })
  .refine((value) => value.maxTime >= value.minTime, {
    message: "Maximum time must be at least the minimum time",
    path: ["maxTime"],
  })
  .refine((value) => value.kind === "expansion" || !value.parentGameId, {
    message: "Only expansions can reference a parent game",
    path: ["parentGameId"],
  });

export const playerInputSchema = z.object({
  playerId: z.string().trim().min(1).max(128).optional(),
  name: trimmedText("Player name", 80),
  score: z.coerce.number().finite().min(-1_000_000).max(1_000_000),
  isWinner: z.boolean().default(false),
  placement: z.coerce.number().int().min(1).max(100).optional(),
  team: z.string().trim().max(40).optional(),
  role: z.string().trim().max(80).optional(),
  faction: z.string().trim().max(80).optional(),
});

export const sessionRoundSchema = z.object({
  label: z.string().trim().min(1).max(80),
  results: z.array(z.object({
    playerIndex: z.coerce.number().int().min(0).max(99),
    score: z.coerce.number().finite().min(-1_000_000).max(1_000_000),
    isWinner: z.boolean().default(false),
  })).min(1).max(100),
  cooperativeOutcome: z.enum(["win", "loss", "draw"]).nullable().default(null),
});

const playSessionFields = z.object({
    clientRequestId: z.string().uuid().optional(),
    gameId: z.string().trim().min(1).max(128),
    playTime: z.coerce.number().int().min(1).max(10_080),
    players: z.array(playerInputSchema).min(1).max(100),
    tournamentId: z.string().trim().min(1).max(128).optional(),
    playedAt: z.preprocess((value) => value === "" ? undefined : value, z.coerce.date().optional()),
    notes: z.string().trim().max(4_000).optional(),
    resultType: z.enum(["competitive", "cooperative"]).default("competitive"),
    cooperativeOutcome: z.enum(["win", "loss", "draw"]).nullable().default(null),
    rounds: z.array(sessionRoundSchema).max(100).default([]),
  });

export const playSessionInputSchema = playSessionFields.superRefine((value, context) => {
  if (value.resultType === "competitive" && !value.players.some((player) => player.isWinner)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "At least one player must be marked as a winner", path: ["players"] });
  }
  if (value.resultType === "cooperative" && !value.cooperativeOutcome) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Choose the cooperative result", path: ["cooperativeOutcome"] });
  }
  const playerKeys = value.players.map((player) => (player.playerId ?? player.name.trim().toLocaleLowerCase()).normalize("NFKC"));
  if (new Set(playerKeys).size !== value.players.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "A player can only appear once in a session", path: ["players"] });
  }
  value.rounds.forEach((round, roundIndex) => {
    const indexes = round.results.map((result) => result.playerIndex);
    if (indexes.length !== value.players.length || new Set(indexes).size !== value.players.length || indexes.some((index) => index >= value.players.length)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Every session player must have exactly one result in each round", path: ["rounds", roundIndex, "results"] });
    }
    if (value.resultType === "competitive" && !round.results.some((result) => result.isWinner)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Mark at least one round winner", path: ["rounds", roundIndex, "results"] });
    }
    if (value.resultType === "cooperative" && !round.cooperativeOutcome) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Choose the cooperative result for this round", path: ["rounds", roundIndex, "cooperativeOutcome"] });
    }
  });
});

export const playSessionUpdateSchema = playSessionFields.partial().extend({
  tournamentId: z.string().trim().min(1).max(128).nullable().optional(),
  revisionReason: z.string().trim().min(3).max(500),
});

export const tournamentInputSchema = z.object({
  name: trimmedText("Tournament name", 120),
  gameIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
  playerIds: z.array(z.string().trim().min(1).max(128)).min(2).max(500).optional(),
  playerNames: z.array(trimmedText("Player name", 80)).min(2).max(500),
  status: z.enum(["Active", "Completed"]).default("Active"),
  format: z.enum(["leaderboard", "round-robin", "single-elimination"]).default("leaderboard"),
  winPoints: z.coerce.number().int().min(0).max(100).default(3),
  drawPoints: z.coerce.number().int().min(0).max(100).default(1),
  lossPoints: z.coerce.number().int().min(0).max(100).default(0),
}).superRefine((value, context) => {
  if (new Set(value.gameIds).size !== value.gameIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Games must be unique", path: ["gameIds"] });
  }
  if (value.playerIds && (value.playerIds.length !== value.playerNames.length || new Set(value.playerIds).size !== value.playerIds.length)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Player IDs must be unique and match the selected players", path: ["playerIds"] });
  }
  const names = value.playerNames.map((name) => name.toLocaleLowerCase().normalize("NFKC"));
  if (new Set(names).size !== names.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Players must be unique", path: ["playerNames"] });
  }
  if (value.format === "round-robin" && value.playerNames.length > 32) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Round-robin tournaments support up to 32 players", path: ["playerNames"] });
  }
  if (value.format === "single-elimination" && value.playerNames.length > 128) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Single-elimination tournaments support up to 128 players", path: ["playerNames"] });
  }
});

export const playerProfileSchema = z.object({
  displayName: trimmedText("Player name", 80),
  nickname: z.string().trim().max(80).default(""),
});

export const playerMergeSchema = z.object({
  sourcePlayerId: z.string().trim().min(1).max(128),
  targetPlayerId: z.string().trim().min(1).max(128),
}).refine((value) => value.sourcePlayerId !== value.targetPlayerId, {
  message: "Choose two different player records",
});

export const gameNightInputSchema = z.object({
  title: trimmedText("Game night title", 120),
  startsAt: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(15).max(1_440),
  notes: z.string().trim().max(4_000).default(""),
  invitedUserIds: z.array(z.string().trim().min(1).max(128)).max(100).default([]),
});

export const gameNightRsvpSchema = z.object({
  status: z.enum(["yes", "maybe", "no"]),
  guests: z.coerce.number().int().min(0).max(20).default(0),
  comment: z.string().trim().max(500).default(""),
  acknowledgePersonalGameImpact: z.boolean().default(false),
});

export const gameNightNominationSchema = z.object({
  gameId: z.string().trim().min(1).max(128),
});

export const gameLoanInputSchema = z.object({
  borrowerName: trimmedText("Borrower name", 120),
  borrowerUserId: z.string().trim().min(1).max(128).regex(/^[^/]+$/, "Invalid borrower").nullable().default(null),
  dueAt: z.preprocess((value) => value === "" ? null : value, z.coerce.date().nullable().default(null)),
  notes: z.string().trim().max(1_000).default(""),
});

export const tournamentMatchResultSchema = z.object({
  matchId: z.string().trim().min(1).max(128),
  scores: z.record(z.string().trim().min(1).max(128), z.coerce.number().finite().min(-1_000_000).max(1_000_000)),
  winnerId: z.string().trim().min(1).max(128).nullable(),
});

export const profileUpdateSchema = z.object({
  displayName: trimmedText("Display name", 80),
  photoURL: z.union([webUrl, z.literal("")]).default(""),
});

export const notificationPreferencesSchema = z.object({
  inApp: z.boolean().default(true),
  email: z.boolean().default(false),
  push: z.boolean().default(false),
  invitations: z.boolean().default(true),
  gameNights: z.boolean().default(true),
  activityDigest: z.boolean().default(false),
});

export const feedbackInputSchema = z.object({
  message: z.string().trim().min(10).max(4_000),
  category: z.enum(["bug", "idea", "other"]).default("other"),
});

export type GameInput = z.infer<typeof gameInputSchema>;
export type GameInputRequest = z.input<typeof gameInputSchema>;
export type PlaySessionInput = z.infer<typeof playSessionInputSchema>;
export type TournamentInput = z.infer<typeof tournamentInputSchema>;
export type GameNightInput = z.infer<typeof gameNightInputSchema>;
export type GameLoanInput = z.infer<typeof gameLoanInputSchema>;
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
