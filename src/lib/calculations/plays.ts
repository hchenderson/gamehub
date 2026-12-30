import type { PlaySession, Player } from "@/services/play-session-service";

export interface Standing { key: string; playerId: string; name: string; plays: number; wins: number; winRate: number }

export function winRate(wins: number, plays: number) {
  return plays ? Math.round((wins / plays) * 100) : 0;
}

/** Players ranked by wins. A linked account counts as one person across households. */
export function standings(sessions: PlaySession[]): Standing[] {
  const rows = new Map<string, Standing>();
  for (const session of sessions) {
    for (const player of session.players) {
      const key = player.userId ?? `${session.householdName ?? "household"}:${player.playerId}`;
      const row = rows.get(key) ?? { key, playerId: player.playerId, name: player.name, plays: 0, wins: 0, winRate: 0 };
      row.plays += 1;
      if (player.isWinner) row.wins += 1;
      row.winRate = winRate(row.wins, row.plays);
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.plays - a.plays || a.name.localeCompare(b.name));
}

export function playsByGame(sessions: PlaySession[]) {
  const counts = new Map<string, { plays: number; lastPlayedAt: string }>();
  for (const session of sessions) {
    const row = counts.get(session.gameId);
    counts.set(session.gameId, {
      plays: (row?.plays ?? 0) + 1,
      lastPlayedAt: row && row.lastPlayedAt > session.playedAt ? row.lastPlayedAt : session.playedAt,
    });
  }
  return counts;
}

/** Counts per calendar month, oldest first. The same month in different years stays separate. */
export function playsByMonth(sessions: PlaySession[], months: number, now = new Date()) {
  const buckets = Array.from({ length: months }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1 - index), 1));
    return { key: date.toISOString().slice(0, 7), label: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }), plays: 0 };
  });
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const session of sessions) {
    const bucket = byKey.get(session.playedAt.slice(0, 7));
    if (bucket) bucket.plays += 1;
  }
  return buckets;
}

/** Winners first, then recorded placement, then score. Never mutates: rounds rely on the stored order. */
export function rankedPlayers(players: Player[]): Player[] {
  return [...players].sort((a, b) =>
    Number(b.isWinner) - Number(a.isWinner)
    || (a.placement ?? Infinity) - (b.placement ?? Infinity) || 0
    || b.score - a.score);
}

export function resultHeadline(session: PlaySession, gameName: string) {
  if (session.resultType === "cooperative") {
    const verb = { win: "The table beat", loss: "The table lost to", draw: "The table drew with" }[session.cooperativeOutcome ?? "draw"];
    return `${verb} ${gameName}`;
  }
  const winners = session.players.filter((player) => player.isWinner).map((player) => player.name);
  if (!winners.length) return `${gameName} was played`;
  if (winners.length === 1) return `${winners[0]} won ${gameName}`;
  if (winners.length === 2) return `${winners[0]} and ${winners[1]} shared ${gameName}`;
  return `${winners.length} players shared ${gameName}`;
}
