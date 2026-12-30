import type { Tournament, TournamentMatch, TournamentStanding } from "@/services/tournament-service";

type StandingsInput = Pick<Tournament, "playerIds" | "playerNames" | "matches"> & Partial<Pick<Tournament, "winPoints" | "drawPoints" | "lossPoints">>;

/** Points table for tournaments played as scheduled matches. */
export function matchStandings({ playerIds, playerNames, matches, winPoints = 3, drawPoints = 1, lossPoints = 0 }: StandingsInput): TournamentStanding[] {
  const stats = new Map(playerIds.map((playerId, index) => [playerId, { playerId, name: playerNames[index] ?? "Player", plays: 0, wins: 0, losses: 0, draws: 0, points: 0, scoreDifferential: 0, winRate: 0 }]));
  for (const match of matches) {
    if (match.status !== "completed" || match.playerIds.length < 2) continue;
    for (const playerId of match.playerIds) {
      const entry = stats.get(playerId);
      if (!entry) continue;
      const other = match.playerIds.filter((id) => id !== playerId).reduce((total, id) => total + Number(match.scores[id] ?? 0), 0);
      entry.plays += 1;
      entry.scoreDifferential += Number(match.scores[playerId] ?? 0) - other;
      if (!match.winnerId) { entry.draws += 1; entry.points += drawPoints; }
      else if (match.winnerId === playerId) { entry.wins += 1; entry.points += winPoints; }
      else { entry.losses += 1; entry.points += lossPoints; }
      entry.winRate = Math.round((entry.wins / entry.plays) * 100);
    }
  }
  return [...stats.values()].sort((a, b) => b.points - a.points || b.scoreDifferential - a.scoreDifferential || b.wins - a.wins || a.name.localeCompare(b.name));
}

export function matchesByRound(matches: TournamentMatch[]) {
  const rounds = new Map<number, TournamentMatch[]>();
  for (const match of matches) rounds.set(match.round, [...(rounds.get(match.round) ?? []), match]);
  return [...rounds].sort(([a], [b]) => a - b).map(([round, entries]) => ({ round, matches: entries }));
}
