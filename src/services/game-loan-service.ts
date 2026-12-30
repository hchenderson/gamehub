"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gameLoanInputSchema, type GameLoanInput } from "@/schemas/domain";
import { getGameOwnershipScope } from "@/lib/game-access";
import { requireHousehold } from "@/server/auth";
import { recordActivity } from "@/server/activity";
import { householdCollection, householdRef } from "@/server/paths";

const documentIdSchema = z.string().trim().min(1).max(128).regex(/^[^/]+$/, "Invalid record ID");

export interface GameLoan {
  id: string;
  gameId: string;
  gameNameSnapshot: string;
  borrowerName: string;
  borrowerUserId?: string;
  checkedOutAt: string;
  dueAt?: string;
  returnedAt?: string;
  notes: string;
  status: "active" | "returned";
  canReturn: boolean;
}

function toIso(value: unknown): string | undefined {
  return value instanceof Timestamp ? value.toDate().toISOString() : undefined;
}

function canManageGame(data: FirebaseFirestore.DocumentData, userId: string, role: string) {
  return role === "owner" || role === "admin"
    || (getGameOwnershipScope(data) === "personal" && data.ownerUserId === userId);
}

function toLoan(document: FirebaseFirestore.DocumentSnapshot, userId: string, role: string): GameLoan {
  const data = document.data() ?? {};
  return {
    id: document.id,
    gameId: String(data.gameId ?? ""),
    gameNameSnapshot: String(data.gameNameSnapshot ?? "Game"),
    borrowerName: String(data.borrowerName ?? "Borrower"),
    borrowerUserId: typeof data.borrowerUserId === "string" ? data.borrowerUserId : undefined,
    checkedOutAt: toIso(data.checkedOutAt) ?? new Date(0).toISOString(),
    dueAt: toIso(data.dueAt),
    returnedAt: toIso(data.returnedAt),
    notes: String(data.notes ?? ""),
    status: data.status === "returned" ? "returned" : "active",
    canReturn: role === "owner" || role === "admin" || data.ownerUserId === userId,
  };
}

export async function getGameLoansByGameId(gameId: string): Promise<GameLoan[]> {
  const context = await requireHousehold();
  const parsedGameId = documentIdSchema.parse(gameId);
  const snapshot = await householdCollection(context.householdId, "gameLoans")
    .where("gameId", "==", parsedGameId)
    .orderBy("checkedOutAt", "desc")
    .limit(100)
    .get();
  return snapshot.docs.map((document) => toLoan(document, context.user.uid, context.role));
}

export async function getLendingOptionsAction(): Promise<Array<{ userId: string; displayName: string }>> {
  const context = await requireHousehold();
  const members = await householdRef(context.householdId).collection("members").orderBy("displayName").get();
  return members.docs.map((member) => ({ userId: member.id, displayName: String(member.get("displayName") ?? "Member") }));
}

export async function checkoutGameAction(gameId: string, input: GameLoanInput): Promise<string> {
  const context = await requireHousehold();
  const parsedGameId = documentIdSchema.parse(gameId);
  const parsed = gameLoanInputSchema.parse(input);
  if (parsed.dueAt && parsed.dueAt.getTime() < Date.now() - 60_000) throw new Error("The due date must be in the future.");
  const gameReference = householdCollection(context.householdId, "games").doc(parsedGameId);
  const loanReference = householdCollection(context.householdId, "gameLoans").doc();

  await gameReference.firestore.runTransaction(async (transaction) => {
    const reads: FirebaseFirestore.DocumentReference[] = [gameReference];
    const borrowerMember = parsed.borrowerUserId ? householdRef(context.householdId).collection("members").doc(parsed.borrowerUserId) : null;
    if (borrowerMember) reads.push(borrowerMember);
    const [game, borrower] = await transaction.getAll(...reads);
    if (!game.exists || game.get("archivedAt")) throw new Error("Game not found.");
    if (!canManageGame(game.data() ?? {}, context.user.uid, context.role)) throw new Error("Only a household administrator or this personal game's owner can lend it.");
    if (game.get("collectionStatus") === "wishlist" || (game.get("availability") ?? "available") !== "available" || game.get("activeLoanId")) throw new Error("This game is not available to lend.");
    if (borrowerMember && !borrower?.exists) throw new Error("The selected borrower is not in this household.");
    const borrowerName = borrower?.exists ? String(borrower.get("displayName") ?? parsed.borrowerName) : parsed.borrowerName;
    const ownerUserId = getGameOwnershipScope(game.data() ?? {}) === "personal" ? String(game.get("ownerUserId")) : null;
    transaction.create(loanReference, {
      gameId: parsedGameId,
      gameNameSnapshot: String(game.get("name") ?? "Game"),
      ownershipScope: getGameOwnershipScope(game.data() ?? {}),
      ownerUserId,
      borrowerName,
      borrowerUserId: parsed.borrowerUserId,
      notes: parsed.notes,
      status: "active",
      checkedOutAt: FieldValue.serverTimestamp(),
      dueAt: parsed.dueAt ? Timestamp.fromDate(parsed.dueAt) : null,
      returnedAt: null,
      createdBy: context.user.uid,
      responsibleUserIds: [...new Set([context.user.uid, ownerUserId].filter(Boolean))],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.update(gameReference, {
      availability: "loaned",
      activeLoanId: loanReference.id,
      loanedTo: borrowerName,
      loanDueAt: parsed.dueAt ? Timestamp.fromDate(parsed.dueAt) : null,
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "game.loaned",
    summary: `loaned a game to ${parsed.borrowerName}`,
    targetType: "game",
    targetId: parsedGameId,
    href: `/games/${parsedGameId}`,
  });
  revalidatePath("/", "layout");
  return loanReference.id;
}

export async function returnGameAction(gameId: string, loanId: string): Promise<void> {
  const context = await requireHousehold();
  const parsedGameId = documentIdSchema.parse(gameId);
  const parsedLoanId = documentIdSchema.parse(loanId);
  const gameReference = householdCollection(context.householdId, "games").doc(parsedGameId);
  const loanReference = householdCollection(context.householdId, "gameLoans").doc(parsedLoanId);
  await gameReference.firestore.runTransaction(async (transaction) => {
    const [game, loan] = await transaction.getAll(gameReference, loanReference);
    if (!game.exists || game.get("archivedAt") || !loan.exists || loan.get("status") !== "active" || loan.get("gameId") !== parsedGameId) throw new Error("Active loan not found.");
    if (!canManageGame(game.data() ?? {}, context.user.uid, context.role)) throw new Error("Only a household administrator or this personal game's owner can return it.");
    if (game.get("activeLoanId") !== parsedLoanId) throw new Error("The game and loan records are out of sync. Contact a household administrator.");
    transaction.update(loanReference, { status: "returned", returnedAt: FieldValue.serverTimestamp(), returnedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp() });
    transaction.update(gameReference, { availability: "available", activeLoanId: null, loanedTo: null, loanDueAt: null, updatedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp() });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "game.returned",
    summary: "checked in a loaned game",
    targetType: "game",
    targetId: parsedGameId,
    href: `/games/${parsedGameId}`,
  });
  revalidatePath("/", "layout");
}
