"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { gameInputSchema, type GameInput } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";

export type AddGameData = GameInput;

export interface Game extends GameInput {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

function timestampToIso(value: unknown): string | undefined {
  return value instanceof Timestamp ? value.toDate().toISOString() : undefined;
}

function fromFirestore(document: FirebaseFirestore.DocumentSnapshot): Game {
  const data = document.data() ?? {};
  return {
    id: document.id,
    name: String(data.name ?? ""),
    gameMechanic: String(data.gameMechanic ?? ""),
    minPlayers: Number(data.minPlayers ?? 1),
    maxPlayers: Number(data.maxPlayers ?? 1),
    minTime: Number(data.minTime ?? 1),
    maxTime: Number(data.maxTime ?? 1),
    isFavorite: data.isFavorite === true,
    boxColor: String(data.boxColor ?? ""),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function addGame(input: AddGameData): Promise<string> {
  const context = await requireHousehold();
  const game = gameInputSchema.parse(input);
  const document = householdCollection(context.householdId, "games").doc();
  await document.create({
    ...game,
    createdBy: context.user.uid,
    updatedBy: context.user.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    archivedAt: null,
  });
  revalidatePath("/", "layout");
  return document.id;
}

export async function getGames(): Promise<Game[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "games")
    .where("archivedAt", "==", null)
    .orderBy("name")
    .limit(500)
    .get();
  return snapshot.docs.map(fromFirestore);
}

export async function getGameById(id: string): Promise<Game | null> {
  const context = await requireHousehold();
  const document = await householdCollection(context.householdId, "games").doc(id).get();
  if (!document.exists || document.get("archivedAt")) return null;
  return fromFirestore(document);
}

export async function updateGame(id: string, input: Partial<AddGameData>): Promise<void> {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "games").doc(id);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("archivedAt")) throw new Error("Game not found.");
    const merged = gameInputSchema.parse({ ...current.data(), ...input });
    transaction.update(reference, {
      ...merged,
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/", "layout");
}

export async function deleteGame(id: string): Promise<void> {
  const context = await requireHousehold(["owner", "admin"]);
  const reference = householdCollection(context.householdId, "games").doc(id);
  const document = await reference.get();
  if (!document.exists || document.get("archivedAt")) throw new Error("Game not found.");
  await reference.update({
    archivedAt: FieldValue.serverTimestamp(),
    archivedBy: context.user.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  revalidatePath("/", "layout");
}
