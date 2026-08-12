"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { tournamentInputSchema, tournamentMatchResultSchema, type TournamentInput } from "@/schemas/domain";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";
import { resolvePlayersInTransaction } from "@/server/repositories/player-repository";
import { recordActivity } from "@/server/activity";
import { assertGameCanBePlayed, getGameOwnershipScope } from "@/lib/game-access";

export interface TournamentMatch {
  id: string;
  round: number;
  label: string;
  playerIds: string[];
  sourceMatchIds: string[];
  nextMatchId?: string;
  status: "waiting" | "pending" | "completed";
  scores: Record<string, number>;
  winnerId: string | null;
}

export interface TournamentStanding {
  playerId: string;
  name: string;
  plays: number;
  wins: number;
  losses?: number;
  draws?: number;
  points?: number;
  scoreDifferential?: number;
  winRate: number;
}

export type AddTournamentData = TournamentInput;

export interface Tournament extends TournamentInput {
  id: string;
  playerIds: string[];
  createdAt: string;
  completedAt?: string;
  finalStandings?: TournamentStanding[];
  championPlayerIds?: string[];
  matches: TournamentMatch[];
}

function toIso(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : new Date(0).toISOString();
}

function fromFirestore(document: FirebaseFirestore.DocumentSnapshot): Tournament {
  const data = document.data() ?? {};
  return {
    id: document.id,
    name: String(data.name),
    gameIds: Array.isArray(data.gameIds) ? data.gameIds : [],
    playerIds: Array.isArray(data.playerIds) ? data.playerIds : [],
    playerNames: Array.isArray(data.playerNames) ? data.playerNames : [],
    status: data.status === "Completed" ? "Completed" : "Active",
    createdAt: toIso(data.createdAt),
    completedAt: data.completedAt ? toIso(data.completedAt) : undefined,
    finalStandings: Array.isArray(data.finalStandings) ? data.finalStandings : undefined,
    championPlayerIds: Array.isArray(data.championPlayerIds) ? data.championPlayerIds : undefined,
    format: ["round-robin", "single-elimination"].includes(data.format) ? data.format : "leaderboard",
    winPoints: Number(data.winPoints ?? 3),
    drawPoints: Number(data.drawPoints ?? 1),
    lossPoints: Number(data.lossPoints ?? 0),
    matches: Array.isArray(data.matches) ? data.matches : [],
  };
}

function createRoundRobinMatches(playerIds: string[]): TournamentMatch[] {
  const matches: TournamentMatch[] = [];
  for (let left = 0; left < playerIds.length; left += 1) {
    for (let right = left + 1; right < playerIds.length; right += 1) {
      matches.push({ id: `rr-${left + 1}-${right + 1}`, round: 1, label: `Match ${matches.length + 1}`, playerIds: [playerIds[left]!, playerIds[right]!], sourceMatchIds: [], status: "pending", scores: {}, winnerId: null });
    }
  }
  return matches;
}

function createSingleEliminationMatches(playerIds: string[]): TournamentMatch[] {
  const size = 2 ** Math.ceil(Math.log2(playerIds.length));
  const rounds = Math.log2(size);
  const matches: TournamentMatch[] = [];
  let previousRound: TournamentMatch[] = [];
  for (let round = 1; round <= rounds; round += 1) {
    const count = size / (2 ** round);
    const current: TournamentMatch[] = [];
    for (let index = 0; index < count; index += 1) {
      const id = `r${round}m${index + 1}`;
      const sourceMatchIds = round === 1 ? [] : [previousRound[index * 2]!.id, previousRound[index * 2 + 1]!.id];
      const seeded = round === 1 ? [playerIds[index], playerIds[size - index - 1]].filter(Boolean) as string[] : [];
      current.push({ id, round, label: round === rounds ? "Final" : `Round ${round} · Match ${index + 1}`, playerIds: seeded, sourceMatchIds, status: seeded.length === 2 ? "pending" : seeded.length === 1 ? "completed" : "waiting", scores: {}, winnerId: seeded.length === 1 ? seeded[0]! : null });
    }
    matches.push(...current);
    previousRound.forEach((match, index) => { match.nextMatchId = current[Math.floor(index / 2)]?.id; });
    previousRound = current;
  }
  propagateBracket(matches);
  return matches;
}

function propagateBracket(matches: TournamentMatch[]) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const match of matches.filter((candidate) => candidate.sourceMatchIds.length && candidate.status !== "completed")) {
      const sources = match.sourceMatchIds.map((id) => matches.find((candidate) => candidate.id === id)!);
      if (sources.some((source) => source.status !== "completed")) continue;
      const players = sources.map((source) => source.winnerId).filter(Boolean) as string[];
      match.playerIds = [...new Set(players)];
      if (match.playerIds.length === 1) {
        match.status = "completed";
        match.winnerId = match.playerIds[0]!;
        changed = true;
      } else if (match.playerIds.length === 2 && match.status === "waiting") {
        match.status = "pending";
        changed = true;
      }
    }
  }
}

function createMatches(format: TournamentInput["format"], playerIds: string[]) {
  if (format === "round-robin") return createRoundRobinMatches(playerIds);
  if (format === "single-elimination") return createSingleEliminationMatches(playerIds);
  return [];
}

export async function addTournament(input: AddTournamentData): Promise<string> {
  const context = await requireHousehold();
  const parsed = tournamentInputSchema.parse({ ...input, status: "Active" });
  const reference = householdCollection(context.householdId, "tournaments").doc();
  await reference.firestore.runTransaction(async (transaction) => {
    const games = await transaction.getAll(...parsed.gameIds.map((id) => householdCollection(context.householdId, "games").doc(id)));
    if (games.some((game) => !game.exists || game.get("archivedAt"))) throw new Error("A selected game is unavailable.");
    const players = await resolvePlayersInTransaction(
      transaction,
      context.householdId,
      parsed.playerNames.map((name, index) => ({ playerId: parsed.playerIds?.[index], name })),
    );
    for (const game of games) {
      if (parsed.format !== "leaderboard" && getGameOwnershipScope(game.data() ?? {}) === "personal") {
        throw new Error("Personal games cannot be used for round-robin or elimination brackets because the owner may not appear in every match. Use a leaderboard tournament instead.");
      }
      assertGameCanBePlayed(game.data() ?? {}, players);
    }
    const playerIds = players.map((player) => player.playerId);
    transaction.create(reference, {
      name: parsed.name,
      gameIds: parsed.gameIds,
      playerIds,
      playerNames: players.map((player) => player.name),
      status: "Active",
      format: parsed.format,
      winPoints: parsed.winPoints,
      drawPoints: parsed.drawPoints,
      lossPoints: parsed.lossPoints,
      matches: createMatches(parsed.format, playerIds),
      createdBy: context.user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      archivedAt: null,
    });
  });
  await recordActivity({ householdId: context.householdId, actorId: context.user.uid, actorName: String(context.user.name ?? context.user.email ?? "Member"), type: "tournament.created", summary: `created ${parsed.name}`, targetType: "tournament", targetId: reference.id, href: `/tournaments/${reference.id}` });
  revalidatePath("/tournaments");
  return reference.id;
}

export async function updateTournament(id: string, input: Partial<AddTournamentData>): Promise<void> {
  const context = await requireHousehold();
  const reference = householdCollection(context.householdId, "tournaments").doc(id);
  await reference.firestore.runTransaction(async (transaction) => {
    const current = await transaction.get(reference);
    if (!current.exists || current.get("archivedAt")) throw new Error("Tournament not found.");
    if (current.get("status") === "Completed") throw new Error("A completed tournament is locked.");
    const parsed = tournamentInputSchema.parse({ ...current.data(), ...input, status: "Active" });
    const games = await transaction.getAll(...parsed.gameIds.map((gameId) => householdCollection(context.householdId, "games").doc(gameId)));
    if (games.some((game) => !game.exists || game.get("archivedAt"))) throw new Error("A selected game is unavailable.");
    const players = await resolvePlayersInTransaction(
      transaction,
      context.householdId,
      parsed.playerNames.map((name, index) => ({ playerId: parsed.playerIds?.[index], name })),
    );
    for (const game of games) {
      if (parsed.format !== "leaderboard" && getGameOwnershipScope(game.data() ?? {}) === "personal") {
        throw new Error("Personal games cannot be used for round-robin or elimination brackets because the owner may not appear in every match. Use a leaderboard tournament instead.");
      }
      assertGameCanBePlayed(game.data() ?? {}, players);
    }
    const hasReportedMatches = ((current.get("matches") ?? []) as TournamentMatch[]).some((match) => Object.keys(match.scores ?? {}).length > 0);
    const nextPlayerIds = players.map((player) => player.playerId);
    if (hasReportedMatches && (parsed.format !== current.get("format") || nextPlayerIds.join("|") !== ((current.get("playerIds") ?? []) as string[]).join("|"))) {
      throw new Error("The format and roster are locked after the first match result.");
    }
    transaction.update(reference, {
      name: parsed.name,
      gameIds: parsed.gameIds,
      playerIds: nextPlayerIds,
      playerNames: players.map((player) => player.name),
      format: parsed.format,
      winPoints: parsed.winPoints,
      drawPoints: parsed.drawPoints,
      lossPoints: parsed.lossPoints,
      matches: hasReportedMatches ? current.get("matches") : createMatches(parsed.format, nextPlayerIds),
      updatedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  revalidatePath("/", "layout");
}

export async function reportTournamentMatchAction(tournamentId: string, input: { matchId: string; scores: Record<string, number>; winnerId: string | null }) {
  const context = await requireHousehold();
  const parsed = tournamentMatchResultSchema.parse(input);
  const reference = householdCollection(context.householdId, "tournaments").doc(tournamentId);
  await reference.firestore.runTransaction(async (transaction) => {
    const tournament = await transaction.get(reference);
    if (!tournament.exists || tournament.get("archivedAt") || tournament.get("status") !== "Active") throw new Error("Tournament not found or locked.");
    const format = tournament.get("format") as TournamentInput["format"];
    const matches = structuredClone((tournament.get("matches") ?? []) as TournamentMatch[]);
    const match = matches.find((candidate) => candidate.id === parsed.matchId);
    if (!match || !["pending", "completed"].includes(match.status)) throw new Error("That match is not ready for a result.");
    if (match.status === "completed" && !["owner", "admin"].includes(context.role)) throw new Error("Only a household administrator can correct a reported result.");
    if (match.playerIds.length < 2) throw new Error("Automatic bye matches do not accept scores.");
    if (Object.keys(parsed.scores).some((playerId) => !match.playerIds.includes(playerId)) || match.playerIds.some((playerId) => parsed.scores[playerId] === undefined)) throw new Error("Enter a score for every match participant.");
    if (parsed.winnerId && !match.playerIds.includes(parsed.winnerId)) throw new Error("The winner must be a match participant.");
    const highestScore = Math.max(...match.playerIds.map((playerId) => parsed.scores[playerId]!));
    const scoreLeaders = match.playerIds.filter((playerId) => parsed.scores[playerId] === highestScore);
    const scoreWinner = scoreLeaders.length === 1 ? scoreLeaders[0]! : null;
    if (parsed.winnerId !== scoreWinner) throw new Error("The winner must match the highest score; tied scores are recorded as a draw.");
    if (format === "single-elimination" && !parsed.winnerId) throw new Error("Elimination matches cannot end in a draw.");
    if (format === "single-elimination" && match.status === "completed") {
      let descendantId = match.nextMatchId;
      while (descendantId) {
        const descendant = matches.find((candidate) => candidate.id === descendantId);
        if (!descendant) break;
        if (Object.keys(descendant.scores ?? {}).length) throw new Error("A later bracket result has already been reported. Correct later rounds first.");
        descendant.playerIds = [];
        descendant.scores = {};
        descendant.winnerId = null;
        descendant.status = "waiting";
        descendantId = descendant.nextMatchId;
      }
    }
    match.scores = parsed.scores;
    match.winnerId = parsed.winnerId;
    match.status = "completed";
    if (format === "single-elimination") propagateBracket(matches);
    transaction.update(reference, { matches, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "tournament.match_reported",
    summary: "reported a tournament match result",
    targetType: "tournament",
    targetId: tournamentId,
    href: `/tournaments/${tournamentId}`,
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

export async function resetTournamentMatchAction(tournamentId: string, matchId: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const parsedMatchId = tournamentMatchResultSchema.shape.matchId.parse(matchId);
  const reference = householdCollection(context.householdId, "tournaments").doc(tournamentId);
  await reference.firestore.runTransaction(async (transaction) => {
    const tournament = await transaction.get(reference);
    if (!tournament.exists || tournament.get("archivedAt") || tournament.get("status") !== "Active") throw new Error("Tournament not found or locked.");
    const matches = structuredClone((tournament.get("matches") ?? []) as TournamentMatch[]);
    const match = matches.find((candidate) => candidate.id === parsedMatchId);
    if (!match || match.status !== "completed" || match.playerIds.length < 2) throw new Error("That result cannot be reopened.");
    match.scores = {};
    match.winnerId = null;
    match.status = "pending";
    let descendantId = match.nextMatchId;
    while (descendantId) {
      const descendant = matches.find((candidate) => candidate.id === descendantId);
      if (!descendant) break;
      descendant.playerIds = [];
      descendant.scores = {};
      descendant.winnerId = null;
      descendant.status = "waiting";
      descendantId = descendant.nextMatchId;
    }
    transaction.update(reference, { matches, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "tournament.match_reopened",
    summary: "reopened a tournament match result and its dependent bracket",
    targetType: "tournament",
    targetId: tournamentId,
    href: `/tournaments/${tournamentId}`,
  });
  revalidatePath(`/tournaments/${tournamentId}`);
}

function matchStandings(tournament: FirebaseFirestore.DocumentSnapshot): TournamentStanding[] {
  const ids = tournament.get("playerIds") as string[];
  const names = tournament.get("playerNames") as string[];
  const stats = new Map(ids.map((playerId, index) => [playerId, { playerId, name: names[index] ?? "Player", plays: 0, wins: 0, losses: 0, draws: 0, points: 0, scoreDifferential: 0, winRate: 0 }]));
  const winPoints = Number(tournament.get("winPoints") ?? 3);
  const drawPoints = Number(tournament.get("drawPoints") ?? 1);
  const lossPoints = Number(tournament.get("lossPoints") ?? 0);
  for (const match of (tournament.get("matches") ?? []) as TournamentMatch[]) {
    if (match.status !== "completed" || match.playerIds.length < 2) continue;
    match.playerIds.forEach((playerId) => {
      const entry = stats.get(playerId)!;
      entry.plays += 1;
      const own = Number(match.scores[playerId] ?? 0);
      const other = match.playerIds.filter((id) => id !== playerId).reduce((total, id) => total + Number(match.scores[id] ?? 0), 0);
      entry.scoreDifferential += own - other;
      if (!match.winnerId) { entry.draws += 1; entry.points += drawPoints; }
      else if (match.winnerId === playerId) { entry.wins += 1; entry.points += winPoints; }
      else { entry.losses += 1; entry.points += lossPoints; }
      entry.winRate = Math.round((entry.wins / entry.plays) * 100);
    });
  }
  return [...stats.values()].sort((a, b) => b.points - a.points || b.scoreDifferential - a.scoreDifferential || b.wins - a.wins || a.name.localeCompare(b.name));
}

export async function deleteTournament(id: string): Promise<void> {
  const context = await requireHousehold(["owner", "admin"]);
  const reference = householdCollection(context.householdId, "tournaments").doc(id);
  const current = await reference.get();
  if (!current.exists || current.get("archivedAt")) throw new Error("Tournament not found.");
  await reference.update({ archivedAt: FieldValue.serverTimestamp(), archivedBy: context.user.uid });
  revalidatePath("/tournaments");
}

export async function getTournaments(): Promise<Tournament[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "tournaments")
    .where("archivedAt", "==", null)
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return snapshot.docs.map(fromFirestore);
}

export async function getActiveTournaments(): Promise<Tournament[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "tournaments")
    .where("status", "==", "Active")
    .where("archivedAt", "==", null)
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();
  return snapshot.docs.map(fromFirestore);
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  const context = await requireHousehold();
  const document = await householdCollection(context.householdId, "tournaments").doc(id).get();
  return document.exists && !document.get("archivedAt") ? fromFirestore(document) : null;
}

export async function completeTournamentAction(tournamentId: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const tournamentRef = householdCollection(context.householdId, "tournaments").doc(tournamentId);
  await tournamentRef.firestore.runTransaction(async (transaction) => {
    const tournament = await transaction.get(tournamentRef);
    if (!tournament.exists || tournament.get("archivedAt")) throw new Error("Tournament not found.");
    if (tournament.get("status") === "Completed") return;
    const format = (tournament.get("format") ?? "leaderboard") as TournamentInput["format"];
    if (format !== "leaderboard") {
      const matches = (tournament.get("matches") ?? []) as TournamentMatch[];
      if (matches.some((match) => match.status !== "completed")) throw new Error("Report every match before completing the tournament.");
      const standings = matchStandings(tournament);
      const top = standings[0];
      transaction.update(tournamentRef, {
        status: "Completed",
        finalStandings: standings,
        championPlayerIds: top ? standings.filter((entry) => entry.points === top.points && entry.scoreDifferential === top.scoreDifferential && entry.wins === top.wins).map((entry) => entry.playerId) : [],
        completedAt: FieldValue.serverTimestamp(), completedBy: context.user.uid, updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }
    const sessions = await transaction.get(
      householdCollection(context.householdId, "playSessions")
        .where("tournamentId", "==", tournamentId)
        .where("archivedAt", "==", null),
    );
    const stats = new Map<string, { playerId: string; name: string; plays: number; wins: number; winRate: number }>();
    for (const playerId of tournament.get("playerIds") as string[]) {
      const index = (tournament.get("playerIds") as string[]).indexOf(playerId);
      stats.set(playerId, { playerId, name: (tournament.get("playerNames") as string[])[index] ?? "Player", plays: 0, wins: 0, winRate: 0 });
    }
    sessions.docs.forEach((session) => {
      (session.get("players") as Array<{ playerId: string; name: string; isWinner: boolean }>).forEach((player) => {
        const entry = stats.get(player.playerId);
        if (!entry) return;
        entry.plays += 1;
        if (player.isWinner) entry.wins += 1;
      });
    });
    const standings = [...stats.values()].map((entry) => ({ ...entry, winRate: entry.plays ? Math.round((entry.wins / entry.plays) * 100) : 0 }))
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
    const top = standings[0];
    const championPlayerIds = top && top.wins > 0
      ? standings.filter((entry) => entry.wins === top.wins && entry.winRate === top.winRate).map((entry) => entry.playerId)
      : [];
    transaction.update(tournamentRef, {
      status: "Completed",
      finalStandings: standings,
      championPlayerIds,
      finalizedSessionIds: sessions.docs.map((document) => document.id),
      completedAt: FieldValue.serverTimestamp(),
      completedBy: context.user.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  await recordActivity({ householdId: context.householdId, actorId: context.user.uid, actorName: String(context.user.name ?? context.user.email ?? "Member"), type: "tournament.completed", summary: "completed a tournament", targetType: "tournament", targetId: tournamentId, href: `/tournaments/${tournamentId}` });
  revalidatePath("/", "layout");
}

export interface TournamentTemplate { id: string; name: string; gameIds: string[]; format: TournamentInput["format"]; winPoints: number; drawPoints: number; lossPoints: number }

export async function getTournamentTemplates(): Promise<TournamentTemplate[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "tournamentTemplates").orderBy("name").limit(100).get();
  return snapshot.docs.map((document) => ({ id: document.id, name: String(document.get("name")), gameIds: document.get("gameIds") ?? [], format: document.get("format") ?? "leaderboard", winPoints: Number(document.get("winPoints") ?? 3), drawPoints: Number(document.get("drawPoints") ?? 1), lossPoints: Number(document.get("lossPoints") ?? 0) }));
}

export async function saveTournamentTemplateAction(tournamentId: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const tournament = await householdCollection(context.householdId, "tournaments").doc(tournamentId).get();
  if (!tournament.exists || tournament.get("archivedAt")) throw new Error("Tournament not found.");
  await householdCollection(context.householdId, "tournamentTemplates").doc(tournamentId).set({ name: String(tournament.get("name")), gameIds: tournament.get("gameIds") ?? [], format: tournament.get("format") ?? "leaderboard", winPoints: tournament.get("winPoints") ?? 3, drawPoints: tournament.get("drawPoints") ?? 1, lossPoints: tournament.get("lossPoints") ?? 0, createdAt: FieldValue.serverTimestamp(), createdBy: context.user.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid }, { merge: true });
  revalidatePath("/tournaments");
}

export async function editTournamentAction(tournamentId: string, data: Omit<AddTournamentData, "status">) {
  await updateTournament(tournamentId, data);
}

export async function deleteTournamentAction(tournamentId: string) {
  await deleteTournament(tournamentId);
}
