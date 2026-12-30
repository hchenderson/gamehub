import type { AddPlaySessionData, PlaySession, UpdatePlaySessionData } from "@/services/play-session-service";

export interface DraftPlayer { key: string; playerId?: string; name: string; score: string; isWinner: boolean; placement: string; team: string; role: string; faction: string }
export interface DraftRound { key: string; label: string; scores: Record<string, string>; outcome: Outcome | ""; /** Winners recorded by hand; dropped once the scores change. */ winners?: string[] }
export type Outcome = "win" | "loss" | "draw";
export interface PlayDraft {
  requestId: string;
  gameId: string;
  players: DraftPlayer[];
  lowestWins: boolean;
  winnersChosen: boolean;
  cooperative: boolean;
  outcome: Outcome | "";
  rounds: DraftRound[];
  /** The recorded totals differ from the round sums, so the totals stay as typed. */
  keepTotals?: boolean;
  playTime: string;
  playedAt: string;
  tournamentId: string;
  notes: string;
}

const number = (value: string) => Number(value.trim() || 0);

/** Totals each player's rounds. Without rounds, the typed score stands. */
export function totalScore(draft: PlayDraft, player: DraftPlayer) {
  return draft.rounds.length && !draft.keepTotals ? draft.rounds.reduce((total, round) => total + number(round.scores[player.key] ?? ""), 0) : number(player.score);
}

function leaders(keys: string[], score: (key: string) => number, lowestWins: boolean) {
  const values = keys.map(score);
  const best = lowestWins ? Math.min(...values) : Math.max(...values);
  return new Set(keys.filter((_, index) => values[index] === best));
}

/** The people marked as winners: chosen by hand, or worked out from the scores once any are entered. */
export function winnerKeys(draft: PlayDraft): Set<string> {
  if (draft.cooperative) return new Set(draft.outcome === "win" ? draft.players.map((player) => player.key) : []);
  if (draft.winnersChosen) return new Set(draft.players.filter((player) => player.isWinner).map((player) => player.key));
  const scored = draft.rounds.length ? draft.rounds.some((round) => Object.values(round.scores).some((value) => value.trim())) : draft.players.some((player) => player.score.trim());
  if (!scored) return new Set();
  const byKey = new Map(draft.players.map((player) => [player.key, player]));
  return leaders([...byKey.keys()], (key) => totalScore(draft, byKey.get(key)!), draft.lowestWins);
}

/** Converts what was typed into the exact shape the server stores. Blank optional fields are left out. */
export function toPlaySession(draft: PlayDraft): AddPlaySessionData {
  const winners = winnerKeys(draft);
  const keys = draft.players.map((player) => player.key);
  return {
    clientRequestId: draft.requestId,
    gameId: draft.gameId,
    playTime: Number(draft.playTime),
    players: draft.players.map((player) => ({
      ...(player.playerId ? { playerId: player.playerId } : {}),
      name: player.name.trim(),
      score: totalScore(draft, player),
      isWinner: winners.has(player.key),
      ...(player.placement.trim() ? { placement: Number(player.placement) } : {}),
      ...(player.team.trim() ? { team: player.team.trim() } : {}),
      ...(player.role.trim() ? { role: player.role.trim() } : {}),
      ...(player.faction.trim() ? { faction: player.faction.trim() } : {}),
    })),
    resultType: draft.cooperative ? "cooperative" : "competitive",
    cooperativeOutcome: draft.cooperative && draft.outcome ? draft.outcome : null,
    rounds: draft.rounds.map((round) => {
      const recorded = round.winners?.filter((key) => keys.includes(key)) ?? [];
      const roundWinners = draft.cooperative
        ? new Set(round.outcome === "win" ? keys : [])
        : recorded.length ? new Set(recorded)
        : leaders(keys, (key) => number(round.scores[key] ?? ""), draft.lowestWins);
      return {
        label: round.label.trim(),
        cooperativeOutcome: draft.cooperative && round.outcome ? round.outcome : null,
        results: keys.map((key, playerIndex) => ({ playerIndex, score: number(round.scores[key] ?? ""), isWinner: roundWinners.has(key) })),
      };
    }),
    ...(draft.tournamentId ? { tournamentId: draft.tournamentId } : {}),
    ...(draft.playedAt ? { playedAt: new Date(draft.playedAt) } : {}),
    ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
  };
}

export function toLocalInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Opens a saved play for correction without changing anything that was recorded. */
export function draftFromSession(session: PlaySession): PlayDraft {
  const players = session.players.map((player, index) => ({
    key: player.playerId || `player-${index}`, playerId: player.playerId, name: player.name, score: String(player.score), isWinner: player.isWinner,
    placement: player.placement ? String(player.placement) : "", team: player.team ?? "", role: player.role ?? "", faction: player.faction ?? "",
  }));
  const rounds = session.rounds.map((round, index) => {
    const results = round.results.map((result) => ({ ...result, key: players[result.playerIndex]?.key ?? "" }));
    return {
      key: `round-${index}`, label: round.label, outcome: round.cooperativeOutcome ?? "" as const,
      scores: Object.fromEntries(results.map((result) => [result.key, String(result.score)])),
      winners: results.filter((result) => result.isWinner).map((result) => result.key),
    };
  });
  const draft: PlayDraft = {
    requestId: session.id, gameId: session.gameId, players, lowestWins: false, winnersChosen: true,
    cooperative: session.resultType === "cooperative", outcome: session.cooperativeOutcome ?? "", rounds,
    playTime: String(session.playTime), playedAt: toLocalInput(session.playedAt), tournamentId: session.tournamentId ?? "", notes: session.notes ?? "",
  };
  draft.keepTotals = rounds.length > 0 && players.some((player) => totalScore(draft, player) !== Number(player.score));
  // When the scores explain the recorded winners, let the winners follow corrected scores.
  const recorded = players.filter((player) => player.isWinner).map((player) => player.key);
  for (const lowestWins of [false, true]) {
    const derived = winnerKeys({ ...draft, lowestWins, winnersChosen: false });
    if (!draft.cooperative && derived.size === recorded.length && recorded.every((key) => derived.has(key))) return { ...draft, lowestWins, winnersChosen: false };
  }
  return draft;
}

/** What to send when correcting a play. Anything left alone is left out, so the stored value stays exactly as it was. */
export function toPlayUpdate(draft: PlayDraft, session: PlaySession, revisionReason: string): UpdatePlaySessionData {
  const { clientRequestId: _request, playedAt, tournamentId: _tournament, notes: _notes, ...rest } = toPlaySession(draft);
  return {
    ...rest,
    notes: draft.notes.trim(),
    ...(playedAt && draft.playedAt !== toLocalInput(session.playedAt) ? { playedAt } : {}),
    ...(draft.tournamentId !== (session.tournamentId ?? "") ? { tournamentId: draft.tournamentId || null } : {}),
    revisionReason: revisionReason.trim(),
  };
}
