import { z } from "zod";

const trimmedText = (label: string, max: number) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const householdNameSchema = trimmedText("Household name", 80);

export const householdCreateSchema = z.object({
  name: householdNameSchema,
});

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{8}$/, "Enter a valid 8-character invite code");

export const gameInputSchema = z
  .object({
    name: trimmedText("Game name", 120),
    gameMechanic: trimmedText("Game mechanic", 120),
    boxColor: trimmedText("Box color", 60),
    minPlayers: z.coerce.number().int().min(1).max(100),
    maxPlayers: z.coerce.number().int().min(1).max(100),
    minTime: z.coerce.number().int().min(1).max(10_080),
    maxTime: z.coerce.number().int().min(1).max(10_080),
    isFavorite: z.boolean().default(false),
  })
  .refine((value) => value.maxPlayers >= value.minPlayers, {
    message: "Maximum players must be at least the minimum players",
    path: ["maxPlayers"],
  })
  .refine((value) => value.maxTime >= value.minTime, {
    message: "Maximum time must be at least the minimum time",
    path: ["maxTime"],
  });

export const playerInputSchema = z.object({
  playerId: z.string().trim().min(1).max(128).optional(),
  name: trimmedText("Player name", 80),
  score: z.coerce.number().finite().min(-1_000_000).max(1_000_000),
  isWinner: z.boolean().default(false),
});

const playSessionFields = z.object({
    gameId: z.string().trim().min(1).max(128),
    playTime: z.coerce.number().int().min(1).max(10_080),
    players: z.array(playerInputSchema).min(1).max(100),
    tournamentId: z.string().trim().min(1).max(128).optional(),
    playedAt: z.coerce.date().optional(),
    notes: z.string().trim().max(4_000).optional(),
  });

export const playSessionInputSchema = playSessionFields
  .refine((value) => value.players.some((player) => player.isWinner), {
    message: "At least one player must be marked as a winner",
    path: ["players"],
  })
  .refine(
    (value) =>
      new Set(
        value.players.map((player) =>
          (player.playerId ?? player.name.trim().toLocaleLowerCase()).normalize("NFKC"),
        ),
      ).size === value.players.length,
    { message: "A player can only appear once in a session", path: ["players"] },
  );

export const playSessionUpdateSchema = playSessionFields.partial().extend({
  tournamentId: z.string().trim().min(1).max(128).nullable().optional(),
}).refine(
  (value) => !value.players || value.players.some((player) => player.isWinner),
  { message: "At least one player must be marked as a winner", path: ["players"] },
);

export const tournamentInputSchema = z.object({
  name: trimmedText("Tournament name", 120),
  gameIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
  playerIds: z.array(z.string().trim().min(1).max(128)).min(2).max(500).optional(),
  playerNames: z.array(trimmedText("Player name", 80)).min(2).max(500),
  status: z.enum(["Active", "Completed"]).default("Active"),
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
});

export const feedbackInputSchema = z.object({
  message: z.string().trim().min(10).max(4_000),
  category: z.enum(["bug", "idea", "other"]).default("other"),
});

export type GameInput = z.infer<typeof gameInputSchema>;
export type PlaySessionInput = z.infer<typeof playSessionInputSchema>;
export type TournamentInput = z.infer<typeof tournamentInputSchema>;
