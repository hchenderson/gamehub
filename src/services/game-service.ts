"use server";

import { toLettering } from "@/lib/lettering";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { gameInputSchema, type GameInput, type GameInputRequest } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { enforceRateLimit } from "@/server/rate-limit";
import { recordActivity } from "@/server/activity";
import { getGameOwnershipScope, getGamePlayRestriction } from "@/lib/game-access";
import type { HouseholdRole } from "@/server/auth";

export type AddGameData = GameInputRequest;

export interface Game extends GameInput {
  id: string;
  ownerUserId?: string;
  ownerDisplayName?: string;
  canEdit: boolean;
  canArchive: boolean;
  canChangeOwnership: boolean;
  isPlayable: boolean;
  playRestriction?: string;
  activeLoanId?: string;
  loanedTo?: string;
  loanDueAt?: string;
  canLend: boolean;
  createdAt?: string;
  updatedAt?: string;
}

function timestampToIso(value: unknown): string | undefined {
  return value instanceof Timestamp ? value.toDate().toISOString() : undefined;
}

function fromFirestore(document: FirebaseFirestore.DocumentSnapshot, actorId: string, role: HouseholdRole): Game {
  const data = document.data() ?? {};
  const ownershipScope = getGameOwnershipScope(data);
  const ownerUserId = typeof data.ownerUserId === "string" ? data.ownerUserId : undefined;
  const canManageHousehold = role === "owner" || role === "admin";
  const ownsPersonalGame = ownershipScope === "personal" && ownerUserId === actorId;
  const playRestriction = getGamePlayRestriction(data);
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
    lettering: toLettering(data.lettering),
    description: String(data.description ?? ""),
    categories: Array.isArray(data.categories) ? data.categories.map(String) : [],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    ownershipScope,
    ownerUserId,
    ownerDisplayName: typeof data.ownerDisplayName === "string" ? data.ownerDisplayName : undefined,
    canEdit: ownershipScope === "household" || canManageHousehold || ownsPersonalGame,
    canArchive: canManageHousehold || ownsPersonalGame,
    canChangeOwnership: canManageHousehold || ownsPersonalGame,
    isPlayable: playRestriction === null,
    playRestriction: playRestriction ?? undefined,
    activeLoanId: typeof data.activeLoanId === "string" ? data.activeLoanId : undefined,
    loanedTo: typeof data.loanedTo === "string" ? data.loanedTo : undefined,
    loanDueAt: timestampToIso(data.loanDueAt),
    canLend: canManageHousehold || ownsPersonalGame,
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
  if (game.availability === "loaned") throw new Error("Create the game as available, then use the lending workflow to check it out.");
  const document = householdCollection(context.householdId, "games").doc();
  const normalizedName = game.name.toLocaleLowerCase().normalize("NFKC");
  const ownerUserId = game.ownershipScope === "personal" ? context.user.uid : null;
  const ownerDisplayName = game.ownershipScope === "personal"
    ? String(context.user.name ?? context.user.email ?? "Member")
    : null;
  await document.firestore.runTransaction(async (transaction) => {
    const duplicate = await transaction.get(householdCollection(context.householdId, "games").where("normalizedName", "==", normalizedName).where("archivedAt", "==", null));
    const matchingCopy = duplicate.docs.some((candidate) => {
      const candidateScope = getGameOwnershipScope(candidate.data());
      return candidateScope === game.ownershipScope && (candidateScope === "household" || candidate.get("ownerUserId") === context.user.uid);
    });
    if (matchingCopy) throw new Error(game.ownershipScope === "personal" ? "That game is already in your personal library." : "That game is already in the household library.");
    if (game.parentGameId) {
      const parent = await transaction.get(householdCollection(context.householdId, "games").doc(game.parentGameId));
      if (!parent.exists || parent.get("archivedAt") || parent.get("kind") === "expansion") throw new Error("Choose an active base game as the expansion parent.");
      const parentScope = getGameOwnershipScope(parent.data() ?? {});
      if (game.ownershipScope === "household" && parentScope === "personal") throw new Error("A household expansion cannot depend on a personal base game.");
      if (parentScope === "personal" && parent.get("ownerUserId") !== context.user.uid) throw new Error("A personal expansion cannot depend on another member's personal game.");
    }
    transaction.create(document, {
      ...game,
      normalizedName,
      ownerUserId,
      ownerDisplayName,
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

/** Adds many games at once. Names already on the same shelf are skipped, so repeating an upload is safe. */
export async function importGamesAction(input: AddGameData[], ownershipScope: "household" | "personal"): Promise<{ added: number; skipped: number }> {
  const context = await requireHousehold();
  if (!Array.isArray(input) || input.length < 1 || input.length > 100) throw new Error("Add between 1 and 100 games at a time.");
  await enforceRateLimit({ key: `game-import_${context.user.uid}`, limit: 60, windowMs: 60 * 60 * 1_000 });
  const games = input.map((entry) => gameInputSchema.parse({ ...entry, ownershipScope, availability: "available", parentGameId: null }));
  const collection = householdCollection(context.householdId, "games");
  const personal = ownershipScope === "personal";
  const added = await collection.firestore.runTransaction(async (transaction) => {
    const existing = await transaction.get(collection.where("archivedAt", "==", null));
    const taken = new Set(existing.docs
      .filter((document) => getGameOwnershipScope(document.data()) === ownershipScope && (!personal || document.get("ownerUserId") === context.user.uid))
      .map((document) => String(document.get("name") ?? "").toLocaleLowerCase().normalize("NFKC")));
    let count = 0;
    for (const game of games) {
      const normalizedName = game.name.toLocaleLowerCase().normalize("NFKC");
      if (taken.has(normalizedName)) continue;
      taken.add(normalizedName);
      count += 1;
      transaction.create(collection.doc(), {
        ...game,
        normalizedName,
        ownerUserId: personal ? context.user.uid : null,
        ownerDisplayName: personal ? String(context.user.name ?? context.user.email ?? "Member") : null,
        createdBy: context.user.uid,
        updatedBy: context.user.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        archivedAt: null,
      });
    }
    return count;
  });
  if (added) await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "game.created",
    summary: `added ${added} ${added === 1 ? "game" : "games"} from a list`,
    targetType: "game",
    href: "/games",
  });
  revalidatePath("/", "layout");
  return { added, skipped: games.length - added };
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
  return documents.map((document) => fromFirestore(document, context.user.uid, context.role));
}

export async function getGameById(id: string): Promise<Game | null> {
  const context = await requireHousehold();
  const document = await householdCollection(context.householdId, "games").doc(id).get();
  if (!document.exists || document.get("archivedAt")) return null;
  return fromFirestore(document, context.user.uid, context.role);
}

export async function updateGame(id: string, input: Partial<AddGameData>): Promise<void> {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "games").doc(id);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("archivedAt")) throw new Error("Game not found.");
    const currentScope = getGameOwnershipScope(current.data() ?? {});
    const canManageHousehold = context.role === "owner" || context.role === "admin";
    const ownsPersonalGame = currentScope === "personal" && current.get("ownerUserId") === context.user.uid;
    if (currentScope === "personal" && !canManageHousehold && !ownsPersonalGame) {
      throw new Error("Only the personal game owner or a household administrator can edit this game.");
    }
    const merged = gameInputSchema.parse({ ...current.data(), ...input });
    const activeLoanId = typeof current.get("activeLoanId") === "string" ? String(current.get("activeLoanId")) : null;
    if (activeLoanId && merged.availability !== "loaned") throw new Error("Return the active loan before changing this game's availability.");
    if (!activeLoanId && merged.availability === "loaned") throw new Error("Use the lending workflow to loan a game.");
    if (merged.ownershipScope !== currentScope) {
      if (currentScope === "household" && !canManageHousehold) {
        throw new Error("Only a household administrator can convert a household game to a personal game.");
      }
      if (currentScope === "personal" && !canManageHousehold && !ownsPersonalGame) {
        throw new Error("Only the personal game owner or a household administrator can share this game with the household.");
      }
    }
    const nextOwnerUserId = merged.ownershipScope === "personal"
      ? (currentScope === "personal" ? current.get("ownerUserId") : context.user.uid)
      : null;
    const nextOwnerDisplayName = merged.ownershipScope === "personal"
      ? (currentScope === "personal" ? current.get("ownerDisplayName") : String(context.user.name ?? context.user.email ?? "Member"))
      : null;
    const normalizedName = merged.name.toLocaleLowerCase().normalize("NFKC");
    if (normalizedName !== current.get("normalizedName") || merged.ownershipScope !== currentScope) {
      const duplicate = await transaction.get(householdCollection(context.householdId, "games").where("normalizedName", "==", normalizedName).where("archivedAt", "==", null));
      const matchingCopy = duplicate.docs.some((candidate) => candidate.id !== id
        && getGameOwnershipScope(candidate.data()) === merged.ownershipScope
        && (merged.ownershipScope === "household" || candidate.get("ownerUserId") === nextOwnerUserId));
      if (matchingCopy) throw new Error(merged.ownershipScope === "personal" ? "That game is already in this personal library." : "That game is already in the household library.");
    }
    if (merged.parentGameId) {
      if (merged.parentGameId === id) throw new Error("A game cannot be its own parent.");
      const parent = await transaction.get(householdCollection(context.householdId, "games").doc(merged.parentGameId));
      if (!parent.exists || parent.get("archivedAt") || parent.get("kind") === "expansion") throw new Error("Choose an active base game as the expansion parent.");
      const parentScope = getGameOwnershipScope(parent.data() ?? {});
      if (merged.ownershipScope === "household" && parentScope === "personal") throw new Error("A household expansion cannot depend on a personal base game.");
      if (parentScope === "personal" && parent.get("ownerUserId") !== nextOwnerUserId) throw new Error("A personal expansion cannot depend on another member's personal game.");
    }
    if (currentScope === "household" && merged.ownershipScope === "personal") {
      const children = await transaction.get(householdCollection(context.householdId, "games").where("parentGameId", "==", id).where("archivedAt", "==", null).limit(1));
      if (!children.empty) throw new Error("Reassign this game's active expansions before making it personal.");
    }
    transaction.update(reference, {
      ...merged,
      normalizedName,
      ownerUserId: nextOwnerUserId,
      ownerDisplayName: nextOwnerDisplayName,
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
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "games").doc(id);
  const document = await reference.get();
  if (!document.exists || document.get("archivedAt")) throw new Error("Game not found.");
  if (document.get("activeLoanId")) throw new Error("Return the active loan before archiving this game.");
  const isPersonalOwner = getGameOwnershipScope(document.data() ?? {}) === "personal" && document.get("ownerUserId") === context.user.uid;
  if (!isPersonalOwner && context.role !== "owner" && context.role !== "admin") {
    throw new Error("Only the personal game owner or a household administrator can archive this game.");
  }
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
