"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { gameInputSchema, type GameInput, type GameInputRequest } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { enforceRateLimit } from "@/server/rate-limit";
import { recordActivity } from "@/server/activity";

export type AddGameData = GameInputRequest;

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
    description: String(data.description ?? ""),
    categories: Array.isArray(data.categories) ? data.categories.map(String) : [],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    collectionStatus: ["owned", "wishlist", "borrowed"].includes(data.collectionStatus) ? data.collectionStatus : "owned",
    availability: ["available", "loaned", "unavailable"].includes(data.availability) ? data.availability : "available",
    kind: data.kind === "expansion" ? "expansion" : "base",
    parentGameId: data.parentGameId ? String(data.parentGameId) : null,
    imageUrl: String(data.imageUrl ?? ""),
    bggId: String(data.bggId ?? ""),
    yearPublished: Number.isInteger(data.yearPublished) ? Number(data.yearPublished) : null,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function addGame(input: AddGameData): Promise<string> {
  const context = await requireHousehold();
  const game = gameInputSchema.parse(input);
  const document = householdCollection(context.householdId, "games").doc();
  const normalizedName = game.name.toLocaleLowerCase().normalize("NFKC");
  await document.firestore.runTransaction(async (transaction) => {
    const duplicate = await transaction.get(householdCollection(context.householdId, "games").where("normalizedName", "==", normalizedName).where("archivedAt", "==", null).limit(1));
    if (!duplicate.empty) throw new Error("That game is already in this household.");
    if (game.parentGameId) {
      const parent = await transaction.get(householdCollection(context.householdId, "games").doc(game.parentGameId));
      if (!parent.exists || parent.get("archivedAt") || parent.get("kind") === "expansion") throw new Error("Choose an active base game as the expansion parent.");
    }
    transaction.create(document, {
      ...game,
      normalizedName,
      createdBy: context.user.uid,
      updatedBy: context.user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      archivedAt: null,
    });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "game.created",
    summary: `added ${game.name} to the library`,
    targetType: "game",
    targetId: document.id,
    href: `/games/${document.id}`,
  });
  revalidatePath("/", "layout");
  return document.id;
}

export async function getGames(): Promise<Game[]> {
  const context = await requireHousehold();
  const query = householdCollection(context.householdId, "games")
    .where("archivedAt", "==", null)
    .orderBy("name");
  const documents: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  while (true) {
    const page = await (cursor ? query.startAfter(cursor) : query).limit(500).get();
    documents.push(...page.docs);
    if (page.size < 500) break;
    cursor = page.docs.at(-1);
  }
  return documents.map(fromFirestore);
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
    const normalizedName = merged.name.toLocaleLowerCase().normalize("NFKC");
    if (normalizedName !== current.get("normalizedName")) {
      const duplicate = await transaction.get(householdCollection(context.householdId, "games").where("normalizedName", "==", normalizedName).where("archivedAt", "==", null).limit(2));
      if (duplicate.docs.some((document) => document.id !== id)) throw new Error("That game is already in this household.");
    }
    if (merged.parentGameId) {
      if (merged.parentGameId === id) throw new Error("A game cannot be its own parent.");
      const parent = await transaction.get(householdCollection(context.householdId, "games").doc(merged.parentGameId));
      if (!parent.exists || parent.get("archivedAt") || parent.get("kind") === "expansion") throw new Error("Choose an active base game as the expansion parent.");
    }
    transaction.update(reference, {
      ...merged,
      normalizedName,
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/", "layout");
}

export interface BggGameMetadata {
  bggId: string;
  name: string;
  description: string;
  imageUrl: string;
  yearPublished: number | null;
  minPlayers: number;
  maxPlayers: number;
  minTime: number;
  maxTime: number;
  gameMechanic: string;
  categories: string[];
  kind: "base" | "expansion";
}

function xmlValue(xml: string, tag: string) {
  const attribute = xml.match(new RegExp(`<${tag}[^>]*\\bvalue="([^"]*)"`, "i"))?.[1];
  const content = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"))?.[1];
  return decodeXml(attribute ?? content ?? "");
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#10;/g, "\n")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .trim();
}

function xmlLinks(xml: string, type: string) {
  return [...xml.matchAll(new RegExp(`<link[^>]*\\btype="${type}"[^>]*\\bvalue="([^"]*)"[^>]*/?>`, "gi"))]
    .map((match) => decodeXml(match[1] ?? ""))
    .filter(Boolean);
}

function requiredBggToken() {
  const token = process.env.BGG_APPLICATION_TOKEN;
  if (!token) throw new Error("BoardGameGeek import requires an approved BGG application token.");
  return token;
}

export async function getBggMetadataAction(id: string): Promise<BggGameMetadata> {
  const context = await requireHousehold();
  const bggId = id.trim();
  if (!/^\d+$/.test(bggId)) throw new Error("Enter a numeric BoardGameGeek ID.");
  await enforceRateLimit({ key: `bgg_${context.user.uid}`, limit: 1, windowMs: 5_000 });
  const response = await fetch(`https://boardgamegeek.com/xmlapi2/thing?id=${encodeURIComponent(bggId)}`, {
    headers: { Authorization: `Bearer ${requiredBggToken()}`, "User-Agent": "GameHub/1.0" },
    next: { revalidate: 86_400 },
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "BoardGameGeek authorization failed." : "BoardGameGeek is temporarily unavailable.");
  const xml = await response.text();
  const item = xml.match(/<item\b[^>]*type="(boardgame|boardgameexpansion)"[^>]*>[\s\S]*?<\/item>/i);
  if (!item) throw new Error("No BoardGameGeek game was found for that ID.");
  const body = item[0];
  const primaryName = body.match(/<name[^>]*type="primary"[^>]*value="([^"]*)"/i)?.[1];
  const playingTime = Number(xmlValue(body, "playingtime")) || 60;
  const minPlayTime = Number(xmlValue(body, "minplaytime")) || playingTime;
  const maxPlayTime = Number(xmlValue(body, "maxplaytime")) || playingTime;
  return {
    bggId,
    name: decodeXml(primaryName ?? "Unknown game"),
    description: xmlValue(body, "description").replace(/<br\s*\/?\s*>/gi, "\n").replace(/<[^>]+>/g, ""),
    imageUrl: xmlValue(body, "image"),
    yearPublished: Number(xmlValue(body, "yearpublished")) || null,
    minPlayers: Number(xmlValue(body, "minplayers")) || 1,
    maxPlayers: Number(xmlValue(body, "maxplayers")) || 1,
    minTime: minPlayTime,
    maxTime: maxPlayTime,
    gameMechanic: xmlLinks(body, "boardgamemechanic").join(", ") || "Other",
    categories: xmlLinks(body, "boardgamecategory"),
    kind: item[1]?.toLowerCase() === "boardgameexpansion" ? "expansion" : "base",
  };
}

export async function deleteGame(id: string): Promise<void> {
  const context = await requireHousehold(["owner", "admin"]);
  const reference = householdCollection(context.householdId, "games").doc(id);
  const document = await reference.get();
  if (!document.exists || document.get("archivedAt")) throw new Error("Game not found.");
  const expansions = await householdCollection(context.householdId, "games")
    .where("parentGameId", "==", id)
    .where("archivedAt", "==", null)
    .limit(1)
    .get();
  if (!expansions.empty) throw new Error("Archive or reassign this game's active expansions first.");
  await reference.update({
    archivedAt: FieldValue.serverTimestamp(),
    archivedBy: context.user.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  revalidatePath("/", "layout");
}
