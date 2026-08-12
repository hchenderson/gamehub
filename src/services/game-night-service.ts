"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { gameNightInputSchema, gameNightNominationSchema, gameNightRsvpSchema, type GameNightInput } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { recordActivity } from "@/server/activity";
import { enforceRateLimit } from "@/server/rate-limit";
import { householdCollection, householdRef } from "@/server/paths";
import { getGames, type Game } from "@/services/game-service";
import { getActiveHouseholdDetails, type HouseholdMember } from "@/services/household-service";

export interface GameNightRsvp {
  userId: string;
  displayName: string;
  status: "yes" | "maybe" | "no";
  guests: number;
  comment: string;
}

export interface GameNightNomination {
  gameId: string;
  gameName: string;
  nominatedBy: string;
}

export interface GameNight {
  id: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  notes: string;
  status: "planned" | "completed" | "cancelled";
  createdBy: string;
  invitedUserIds: string[];
  rsvps: GameNightRsvp[];
  nominations: GameNightNomination[];
  votes: Record<string, string[]>;
  recommendations: Array<{ gameId: string; name: string; reason: string; votes: number }>;
  ownerAttendanceIssues: Array<{ gameId: string; gameName: string; ownerUserId: string; ownerName: string; status: "not-invited" | "awaiting-rsvp" | "maybe" | "declined" }>;
}

function toIso(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : new Date(0).toISOString();
}

function recommendGames(gameNight: Omit<GameNight, "recommendations" | "ownerAttendanceIssues">, games: Game[]) {
  const playerCount = Math.max(1, gameNight.rsvps.filter((rsvp) => rsvp.status === "yes").reduce((total, rsvp) => total + 1 + rsvp.guests, 0));
  const voteCounts = Object.values(gameNight.votes).flat().reduce<Record<string, number>>((counts, gameId) => ({ ...counts, [gameId]: (counts[gameId] ?? 0) + 1 }), {});
  const nominatedIds = new Set(gameNight.nominations.map((nomination) => nomination.gameId));
  return games
    .filter((game) => game.collectionStatus !== "wishlist" && game.availability === "available" && game.kind === "base")
    .filter((game) => game.ownershipScope === "household" || gameNight.rsvps.some((rsvp) => rsvp.userId === game.ownerUserId && rsvp.status === "yes"))
    .filter((game) => game.minPlayers <= playerCount && game.maxPlayers >= playerCount && game.minTime <= gameNight.durationMinutes)
    .map((game) => ({
      gameId: game.id,
      name: game.name,
      votes: voteCounts[game.id] ?? 0,
      nominated: nominatedIds.has(game.id),
      fit: Math.abs(((game.minTime + game.maxTime) / 2) - gameNight.durationMinutes),
      reason: `${playerCount}-player fit · ${game.minTime}–${game.maxTime} minutes${game.isFavorite ? " · household favorite" : ""}${game.ownershipScope === "personal" ? ` · ${game.ownerDisplayName ?? "owner"} attending` : ""}`,
    }))
    .sort((a, b) => Number(b.nominated) - Number(a.nominated) || b.votes - a.votes || a.fit - b.fit || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map(({ gameId, name, reason, votes }) => ({ gameId, name, reason, votes }));
}

function fromFirestore(document: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot, games: Game[]): GameNight {
  const data = document.data() ?? {};
  const base = {
    id: document.id,
    title: String(data.title ?? "Game night"),
    startsAt: toIso(data.startsAt),
    durationMinutes: Number(data.durationMinutes ?? 180),
    notes: String(data.notes ?? ""),
    status: (["planned", "completed", "cancelled"].includes(data.status) ? data.status : "planned") as GameNight["status"],
    createdBy: String(data.createdBy ?? ""),
    invitedUserIds: Array.isArray(data.invitedUserIds) ? data.invitedUserIds.map(String) : [],
    rsvps: Array.isArray(data.rsvps) ? data.rsvps as GameNightRsvp[] : [],
    nominations: Array.isArray(data.nominations) ? data.nominations as GameNightNomination[] : [],
    votes: data.votes && typeof data.votes === "object" ? data.votes as Record<string, string[]> : {},
  };
  const ownerAttendanceIssues = base.nominations.flatMap((nomination) => {
    const game = games.find((candidate) => candidate.id === nomination.gameId);
    if (!game || game.ownershipScope !== "personal" || !game.ownerUserId) return [];
    const rsvp = base.rsvps.find((candidate) => candidate.userId === game.ownerUserId);
    if (rsvp?.status === "yes") return [];
    const status = !base.invitedUserIds.includes(game.ownerUserId) ? "not-invited" : rsvp?.status === "no" ? "declined" : rsvp?.status === "maybe" ? "maybe" : "awaiting-rsvp";
    return [{ gameId: game.id, gameName: game.name, ownerUserId: game.ownerUserId, ownerName: game.ownerDisplayName ?? "Owner", status } as const];
  });
  return { ...base, recommendations: recommendGames(base, games), ownerAttendanceIssues };
}

export async function getGameNightHubData(): Promise<{ gameNights: GameNight[]; games: Game[]; members: HouseholdMember[]; currentUserId: string; canManage: boolean }> {
  const context = await requireHousehold();
  const [games, household, snapshot] = await Promise.all([
    getGames(),
    getActiveHouseholdDetails(),
    householdCollection(context.householdId, "gameNights").where("archivedAt", "==", null).orderBy("startsAt", "desc").limit(100).get(),
  ]);
  return {
    gameNights: snapshot.docs.map((document) => fromFirestore(document, games)),
    games,
    members: household.members,
    currentUserId: context.user.uid,
    canManage: context.role === "owner" || context.role === "admin",
  };
}

export async function createGameNightAction(input: Omit<GameNightInput, "startsAt"> & { startsAt: string | Date }) {
  const context = await requireHousehold();
  await enforceRateLimit({ key: `game-night-create_${context.user.uid}`, limit: 10, windowMs: 60 * 60 * 1_000 });
  const parsed = gameNightInputSchema.parse(input);
  const members = await householdRef(context.householdId).collection("members").get();
  const memberIds = new Set(members.docs.map((member) => member.id));
  const invitedUserIds = [...new Set([
    context.user.uid,
    ...(parsed.invitedUserIds.length ? parsed.invitedUserIds.filter((userId) => memberIds.has(userId)) : [...memberIds]),
  ])];
  const reference = householdCollection(context.householdId, "gameNights").doc();
  await reference.create({
    title: parsed.title,
    startsAt: Timestamp.fromDate(parsed.startsAt),
    durationMinutes: parsed.durationMinutes,
    notes: parsed.notes,
    status: "planned",
    invitedUserIds,
    rsvps: [{ userId: context.user.uid, displayName: context.user.name ?? context.user.email ?? "Member", status: "yes", guests: 0, comment: "" }],
    nominations: [],
    votes: {},
    createdBy: context.user.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    archivedAt: null,
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "gameNight.created",
    summary: `scheduled ${parsed.title}`,
    targetType: "gameNight",
    targetId: reference.id,
    notifyUserIds: invitedUserIds,
    href: "/game-nights",
  });
  revalidatePath("/game-nights");
}

export async function updateGameNightAction(gameNightId: string, input: Omit<GameNightInput, "startsAt"> & { startsAt: string | Date }) {
  const context = await requireHousehold();
  const parsed = gameNightInputSchema.parse(input);
  const reference = householdCollection(context.householdId, "gameNights").doc(gameNightId);
  const [current, members] = await Promise.all([reference.get(), householdRef(context.householdId).collection("members").get()]);
  if (!current.exists || current.get("archivedAt") || current.get("status") !== "planned") throw new Error("That game night can no longer be edited.");
  if (current.get("createdBy") !== context.user.uid && !["owner", "admin"].includes(context.role)) throw new Error("You do not have permission to edit this game night.");
  const memberIds = new Set(members.docs.map((member) => member.id));
  const nominationGameIds = ((current.get("nominations") ?? []) as GameNightNomination[]).map((nomination) => nomination.gameId);
  const nominationGames = nominationGameIds.length
    ? await reference.firestore.getAll(...nominationGameIds.map((gameId) => householdCollection(context.householdId, "games").doc(gameId)))
    : [];
  const requiredOwnerIds = nominationGames
    .filter((game) => game.exists && game.get("ownershipScope") === "personal" && typeof game.get("ownerUserId") === "string")
    .map((game) => String(game.get("ownerUserId")));
  const invitedUserIds = [...new Set([
    String(current.get("createdBy")),
    ...parsed.invitedUserIds.filter((userId) => memberIds.has(userId)),
    ...requiredOwnerIds.filter((userId) => memberIds.has(userId)),
  ])];
  await reference.update({
    title: parsed.title,
    startsAt: Timestamp.fromDate(parsed.startsAt),
    durationMinutes: parsed.durationMinutes,
    notes: parsed.notes,
    invitedUserIds,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: context.user.uid,
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "gameNight.updated",
    summary: `updated ${parsed.title}`,
    targetType: "gameNight",
    targetId: gameNightId,
    notifyUserIds: invitedUserIds,
    href: "/game-nights",
  });
  revalidatePath("/game-nights");
}

export async function rsvpGameNightAction(gameNightId: string, input: { status: "yes" | "maybe" | "no"; guests?: number; comment?: string; acknowledgePersonalGameImpact?: boolean }) {
  const context = await requireHousehold();
  const parsed = gameNightRsvpSchema.parse(input);
  const reference = householdCollection(context.householdId, "gameNights").doc(gameNightId);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("archivedAt") || current.get("status") !== "planned") throw new Error("That game night is not accepting responses.");
    const nominations = (current.get("nominations") ?? []) as GameNightNomination[];
    const nominatedGames = nominations.length
      ? await transaction.getAll(...nominations.map((nomination) => householdCollection(context.householdId, "games").doc(nomination.gameId)))
      : [];
    const affectedPersonalGames = nominatedGames.filter((game) => game.exists && game.get("ownershipScope") === "personal" && game.get("ownerUserId") === context.user.uid);
    if (parsed.status !== "yes" && affectedPersonalGames.length && !parsed.acknowledgePersonalGameImpact) {
      throw new Error(`Your attendance is required for: ${affectedPersonalGames.map((game) => String(game.get("name"))).join(", ")}. Confirm that you want to make those games unavailable for this event.`);
    }
    const rsvps = ((current.get("rsvps") ?? []) as GameNightRsvp[]).filter((rsvp) => rsvp.userId !== context.user.uid);
    rsvps.push({ userId: context.user.uid, displayName: String(context.user.name ?? context.user.email ?? "Member"), status: parsed.status, guests: parsed.guests, comment: parsed.comment });
    transaction.update(reference, { rsvps, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  });
  revalidatePath("/game-nights");
}

export async function nominateGameAction(gameNightId: string, input: { gameId: string }) {
  const context = await requireHousehold();
  const parsed = gameNightNominationSchema.parse(input);
  const reference = householdCollection(context.householdId, "gameNights").doc(gameNightId);
  const gameReference = householdCollection(context.householdId, "games").doc(parsed.gameId);
  const nominated = await reference.firestore.runTransaction(async (transaction) => {
    const [current, game] = await transaction.getAll(reference, gameReference);
    if (!current.exists || current.get("status") !== "planned") throw new Error("That game night is closed.");
    if (!game.exists || game.get("archivedAt") || game.get("availability") === "unavailable" || game.get("availability") === "loaned" || game.get("collectionStatus") === "wishlist") throw new Error("That game is unavailable.");
    const nominations = (current.get("nominations") ?? []) as GameNightNomination[];
    if (nominations.some((nomination) => nomination.gameId === parsed.gameId)) return null;
    const ownerUserId = game.get("ownershipScope") === "personal" ? String(game.get("ownerUserId") ?? "") : "";
    if (game.get("ownershipScope") === "personal" && !ownerUserId) throw new Error("This personal game is missing an owner.");
    if (ownerUserId) {
      const ownerMembership = await transaction.get(householdRef(context.householdId).collection("members").doc(ownerUserId));
      if (!ownerMembership.exists) throw new Error("This personal game's owner is no longer in the household.");
    }
    const invitedUserIds = [...new Set([...(current.get("invitedUserIds") ?? []) as string[], ...(ownerUserId ? [ownerUserId] : [])])];
    transaction.update(reference, {
      nominations: [...nominations, { gameId: parsed.gameId, gameName: String(game.get("name")), nominatedBy: context.user.uid, ownerUserId: ownerUserId || null, ownerDisplayName: game.get("ownerDisplayName") ?? null }],
      invitedUserIds,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: context.user.uid,
    });
    return { gameName: String(game.get("name")), ownerUserId: ownerUserId || null };
  });
  if (nominated?.ownerUserId && nominated.ownerUserId !== context.user.uid) {
    await recordActivity({ householdId: context.householdId, actorId: context.user.uid, actorName: String(context.user.name ?? context.user.email ?? "Member"), type: "gameNight.personal_game_nominated", summary: `nominated your personal game ${nominated.gameName}`, targetType: "gameNight", targetId: gameNightId, notifyUserIds: [nominated.ownerUserId], href: "/game-nights" });
  }
  revalidatePath("/game-nights");
}

export async function toggleGameNightVoteAction(gameNightId: string, gameId: string) {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "gameNights").doc(gameNightId);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("status") !== "planned") throw new Error("Voting is closed.");
    const nominations = (current.get("nominations") ?? []) as GameNightNomination[];
    if (!nominations.some((nomination) => nomination.gameId === gameId)) throw new Error("Nominate that game before voting for it.");
    const votes = { ...((current.get("votes") ?? {}) as Record<string, string[]>) };
    const mine = new Set(votes[context.user.uid] ?? []);
    if (mine.has(gameId)) mine.delete(gameId); else mine.add(gameId);
    votes[context.user.uid] = [...mine].slice(0, 10);
    transaction.update(reference, { votes, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  });
  revalidatePath("/game-nights");
}

export async function setGameNightStatusAction(gameNightId: string, status: "completed" | "cancelled") {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "gameNights").doc(gameNightId);
  const current = await reference.get();
  if (!current.exists || current.get("archivedAt")) throw new Error("Game night not found.");
  if (current.get("createdBy") !== context.user.uid && !["owner", "admin"].includes(context.role)) throw new Error("You do not have permission to close this game night.");
  await reference.update({ status, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: `gameNight.${status}`,
    summary: `${status} ${String(current.get("title") ?? "a game night")}`,
    targetType: "gameNight",
    targetId: gameNightId,
    notifyUserIds: (current.get("invitedUserIds") ?? []) as string[],
    href: "/game-nights",
  });
  revalidatePath("/game-nights");
}
