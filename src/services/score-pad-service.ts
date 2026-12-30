"use server";

import { FieldValue, type DocumentSnapshot } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { liveScoreSchema, scoreSettingsSchema, scoreTemplateSchema, type LiveScore, type ScoreSettings, type ScoreTemplateInput } from "@/schemas/score-pad";
import { requireHousehold, type HouseholdContext } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { enforceRateLimit } from "@/server/rate-limit";

export interface ScoreTemplate { id: string; name: string; gameId: string | null; settings: ScoreSettings; canEdit: boolean }
export interface LiveGame { id: string; /** Changes on every save, so a phone can tell when another one got there first. */ saveId: string; game: LiveScore }
export type SaveLiveResult = { saveId: string } | { newer: LiveGame } | { closed: true };

const LIVE_ID = /^[0-9a-f-]{36}$/;
const canManage = (document: DocumentSnapshot, context: HouseholdContext) => ["owner", "admin"].includes(context.role) || document.get("createdBy") === context.user.uid;

function toTemplate(document: DocumentSnapshot, context: HouseholdContext): ScoreTemplate | null {
  const settings = scoreSettingsSchema.safeParse(document.get("settings"));
  if (!document.exists || document.get("archivedAt") || !settings.success) return null;
  return { id: document.id, name: String(document.get("name")), gameId: document.get("gameId") ?? null, settings: settings.data, canEdit: canManage(document, context) };
}

function toLiveGame(document: DocumentSnapshot): LiveGame | null {
  const game = liveScoreSchema.safeParse(document.get("game"));
  if (!document.exists || document.get("status") !== "playing" || !game.success) return null;
  return { id: document.id, saveId: String(document.get("saveId")), game: game.data };
}

export async function getScoreTemplates(): Promise<ScoreTemplate[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "scoreTemplates").where("archivedAt", "==", null).limit(200).get();
  return snapshot.docs.map((document) => toTemplate(document, context)).filter((template) => template !== null).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getScoreTemplate(id: string): Promise<ScoreTemplate | null> {
  const context = await requireHousehold();
  return toTemplate(await householdCollection(context.householdId, "scoreTemplates").doc(id).get(), context);
}

/** Saves a new template, or replaces one that this person may change. */
export async function saveScoreTemplateAction(id: string | null, input: ScoreTemplateInput): Promise<string> {
  const context = await requireHousehold();
  await enforceRateLimit({ key: `score-template_${context.user.uid}`, limit: 60, windowMs: 60 * 60 * 1_000 });
  const parsed = scoreTemplateSchema.parse(input);
  const templates = householdCollection(context.householdId, "scoreTemplates");
  if (parsed.gameId) {
    const game = await householdCollection(context.householdId, "games").doc(parsed.gameId).get();
    if (!game.exists) throw new Error("That game isn't on the shelf any more.");
  }
  const reference = id ? templates.doc(id) : templates.doc();
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (id && (!current.exists || current.get("archivedAt"))) throw new Error("That template was removed.");
    if (id && !canManage(current, context)) throw new Error("Only the person who made this template or a household administrator can change it.");
    const saved = { ...parsed, updatedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp() };
    if (id) transaction.update(reference, saved);
    else transaction.create(reference, { ...saved, createdBy: context.user.uid, createdAt: FieldValue.serverTimestamp(), archivedAt: null });
  });
  revalidatePath("/score", "layout");
  return reference.id;
}

export async function archiveScoreTemplateAction(id: string) {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "scoreTemplates").doc(id);
  const current = await reference.get();
  if (!current.exists || current.get("archivedAt")) return;
  if (!canManage(current, context)) throw new Error("Only the person who made this template or a household administrator can remove it.");
  await reference.update({ archivedAt: FieldValue.serverTimestamp(), archivedBy: context.user.uid });
  revalidatePath("/score", "layout");
}

export async function getLiveGames(): Promise<LiveGame[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "liveScores").where("status", "==", "playing").limit(50).get();
  return snapshot.docs.map(toLiveGame).filter((game) => game !== null).sort((a, b) => b.game.startedAt.localeCompare(a.game.startedAt));
}

export async function getLiveGame(id: string): Promise<LiveGame | null> {
  const context = await requireHousehold();
  if (!LIVE_ID.test(id)) return null;
  return toLiveGame(await householdCollection(context.householdId, "liveScores").doc(id).get());
}

/** The ID comes from the browser, so pressing Start twice opens one game. */
export async function startLiveGameAction(id: string, input: LiveScore): Promise<void> {
  const context = await requireHousehold();
  await enforceRateLimit({ key: `score-start_${context.user.uid}`, limit: 60, windowMs: 60 * 60 * 1_000 });
  if (!LIVE_ID.test(id)) throw new Error("Start the game again.");
  const game = liveScoreSchema.parse(input);
  const reference = householdCollection(context.householdId, "liveScores").doc(id);
  await reference.firestore.runTransaction(async (transaction) => {
    if ((await transaction.get(reference)).exists) return;
    transaction.create(reference, { status: "playing", gameId: game.gameId, game: plain(game), saveId: crypto.randomUUID(), createdBy: context.user.uid, createdAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp() });
  });
  revalidatePath("/score");
}

/**
 * Saves the pad if nobody else saved since this phone last looked, and otherwise returns the newer pad to merge.
 * `known` lists the saves this phone made or read, including one whose reply never arrived.
 */
export async function saveLiveGameAction(id: string, known: string[], saveId: string, input: LiveScore): Promise<SaveLiveResult> {
  const context = await requireHousehold();
  if (!LIVE_ID.test(id) || !LIVE_ID.test(saveId)) return { closed: true };
  const game = liveScoreSchema.parse(input);
  const reference = householdCollection(context.householdId, "liveScores").doc(id);
  return reference.firestore.runTransaction(async (transaction): Promise<SaveLiveResult> => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("status") !== "playing") return { closed: true };
    if (!known.includes(String(current.get("saveId")))) {
      const newer = toLiveGame(current);
      if (newer) return { newer };
    }
    transaction.update(reference, { game: plain(game), saveId, updatedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp() });
    return { saveId };
  });
}

/** Takes a game off the in-progress list. The pad itself is kept. */
export async function closeLiveGameAction(id: string, status: "finished" | "discarded"): Promise<void> {
  const context = await requireHousehold();
  if (!LIVE_ID.test(id) || !["finished", "discarded"].includes(status)) return;
  const reference = householdCollection(context.householdId, "liveScores").doc(id);
  const current = await reference.get();
  if (!current.exists || current.get("status") !== "playing") return;
  await reference.update({ status, closedBy: context.user.uid, closedAt: FieldValue.serverTimestamp() });
  revalidatePath("/score");
}

/** Firestore rejects undefined, so blank optional fields are dropped. */
function plain(game: LiveScore): LiveScore {
  return JSON.parse(JSON.stringify(game)) as LiveScore;
}
