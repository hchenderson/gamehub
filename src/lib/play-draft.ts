import type { AddPlaySessionData } from "@/services/play-session-service";

export interface DraftPlayer { key: string; playerId?: string; name: string; score: string; isWinner: boolean; placement: string; team: string; role: string; faction: string }
export interface DraftRound { key: string; label: string; scores: Record<string, string>; outcome: Outcome | "" }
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
  playTime: string;
  playedAt: string;
  tournamentId: string;
  notes: string;
}

const number = (value: string) => Number(value.trim() || 0);

/** Totals each player's rounds. Without rounds, the typed score stands. */
export function totalScore(draft: PlayDraft, player: DraftPlayer) {
  return draft.rounds.length ? draft.rounds.reduce((total, round) => total + number(round.scores[player.key] ?? ""), 0) : number(player.score);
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
      const roundWinners = draft.cooperative
        ? new Set(round.outcome === "win" ? keys : [])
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
