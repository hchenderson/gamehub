import type { DraftRound, PlayDraft } from "@/lib/play-draft";
import type { LiveScore, ScoreCells, ScoreRound, ScoreRow, ScoreSettings, Seat } from "@/schemas/score-pad";

type Cell = number | boolean | undefined;
const tidy = (value: number) => Math.round(value * 100) / 100 || 0;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Lines filled in every round, and lines filled in once. Without rounds, everything is filled in once. */
export function padRows(settings: ScoreSettings) {
  return {
    round: settings.rounds === "none" ? [] : settings.rows.filter((row) => row.when === "round"),
    end: settings.rounds === "none" ? settings.rows : settings.rows.filter((row) => row.when === "end"),
  };
}

/** A line's own points, before any multiplier. */
export function rowPoints(row: ScoreRow, value: Cell) {
  if (row.kind === "points") return Math.trunc((Number(value) || 0) / row.per) * (row.points ?? 0);
  if (row.kind === "bonus") return value === true ? row.points ?? 0 : 0;
  return 0;
}

function rowFactor(row: ScoreRow, value: Cell) {
  if (row.points === null) return typeof value === "number" ? value : 1;
  return value === true ? row.points : 1;
}

/** (base + lines) × multipliers + lines that are never multiplied. */
function sheetTotal(rows: ScoreRow[], cells: ScoreCells, seatId: string, options: { base?: number; multiplier?: number; pointsOf: (rowId: string) => number }) {
  const base = options.base ?? 0;
  const entered = rows.filter((row) => row.kind === "points" || row.kind === "bonus").map((row) => ({ row, points: rowPoints(row, cells[row.id]?.[seatId]) }));
  const everything = base + sum(entered.map((entry) => entry.points));
  const automatic = rows.filter((row) => row.kind === "auto").map((row) => ({ row, points: (row.of.length ? sum(row.of.map(options.pointsOf)) : everything) >= row.reach ? row.points ?? 0 : 0 }));
  const lines = [...entered, ...automatic];
  const factor = rows.filter((row) => row.kind === "multiplier").reduce((product, row) => product * rowFactor(row, cells[row.id]?.[seatId]), options.multiplier ?? 1);
  return {
    total: tidy((base + sum(lines.filter(({ row }) => !row.unmultiplied).map(({ points }) => points))) * factor + sum(lines.filter(({ row }) => row.unmultiplied).map(({ points }) => points))),
    earned: new Set(automatic.filter(({ points }) => points).map(({ row }) => row.id)),
  };
}

export interface SeatScore { rounds: number[]; /** Everything outside the rounds, including the starting score. */ end: number; total: number; earned: { rounds: Array<Set<string>>; end: Set<string> } }

export function scoreSeat({ settings, rounds, end }: Pick<LiveScore, "settings" | "rounds" | "end">, seatId: string): SeatScore {
  const rows = padRows(settings);
  const byId = new Map(settings.rows.map((row) => [row.id, row]));
  const pointsIn = (cells: ScoreCells) => (rowId: string) => { const row = byId.get(rowId); return row ? rowPoints(row, cells[rowId]?.[seatId]) : 0; };
  const played = settings.rounds === "none" ? [] : rounds;
  const sheets = played.map((round) => sheetTotal(rows.round, round.cells, seatId, { multiplier: round.multiplier, pointsOf: pointsIn(round.cells) }));
  const scores = sheets.map((sheet) => sheet.total);
  const last = sheetTotal(rows.end, end, seatId, {
    base: settings.start + sum(scores),
    pointsOf: (rowId) => pointsIn(end)(rowId) + sum(played.map((round) => pointsIn(round.cells)(rowId))),
  });
  return { rounds: scores, end: tidy(last.total - sum(scores)), total: last.total, earned: { rounds: sheets.map((sheet) => sheet.earned), end: last.earned } };
}

export const hasEntries = (cells: ScoreCells) => Object.values(cells).some((row) => Object.keys(row).length > 0);

/** The seats in front, or none before anything is entered. */
export function leadingSeats(game: LiveScore): Set<string> {
  if (game.settings.scoring === "shared" || (!game.rounds.some((round) => hasEntries(round.cells)) && !hasEntries(game.end))) return new Set();
  const totals = game.seats.map((seat) => ({ id: seat.id, total: scoreSeat(game, seat.id).total }));
  const best = (game.settings.lowestWins ? Math.min : Math.max)(...totals.map((seat) => seat.total));
  const leaders = totals.filter((seat) => seat.total === best);
  return new Set(leaders.length === totals.length && totals.length > 1 ? [] : leaders.map((seat) => seat.id));
}

/** Seats that have reached the finishing score, counting down when the game starts above it. */
export function finishedSeats(game: LiveScore): Seat[] {
  const { target, start } = game.settings;
  if (target === null) return [];
  return game.seats.filter((seat) => { const { total } = scoreSeat(game, seat.id); return start > target ? total <= target : total >= target; });
}

export function newRound(settings: ScoreSettings, rounds: ScoreRound[]): ScoreRound {
  // Two phones that add the next round at once get the same ID, so it merges into one.
  const next = Math.max(0, ...rounds.map((round) => Number(round.id.slice(1)) || 0)) + 1;
  return { id: `r${next}`, multiplier: settings.roundMultipliers[rounds.length] ?? 1, cells: {} };
}

export function startingRounds(settings: ScoreSettings): ScoreRound[] {
  const rounds: ScoreRound[] = [];
  const count = settings.rounds === "none" ? 0 : settings.rounds === "fixed" ? settings.roundCount : 1;
  while (rounds.length < count) rounds.push(newRound(settings, rounds));
  return rounds;
}

/** Applies changed rules to a game under way. Scores are kept, and only empty rounds are ever dropped. */
export function changeSettings(game: LiveScore, settings: ScoreSettings): LiveScore {
  if (settings.rounds === "none") return { ...game, settings };
  const rounds = [...game.rounds];
  const wanted = settings.rounds === "fixed" ? settings.roundCount : 1;
  while (rounds.length < wanted) rounds.push(newRound(settings, rounds));
  if (settings.rounds === "fixed") while (rounds.length > wanted && !hasEntries(rounds.at(-1)!.cells)) rounds.pop();
  const before = game.settings.roundMultipliers;
  return { ...game, settings, rounds: rounds.map((round, index) => round.multiplier === (before[index] ?? 1) ? { ...round, multiplier: settings.roundMultipliers[index] ?? 1 } : round) };
}

export function setCell(cells: ScoreCells, row: ScoreRow, seatId: string, value: number | boolean | undefined): ScoreCells {
  const next = row.onlyOne && value === true ? {} : { ...cells[row.id] };
  if (value === undefined || value === false) delete next[seatId]; else next[seatId] = value;
  return { ...cells, [row.id]: next };
}

/** Adds up what was typed on the keypad, such as "12+7". Blank or unfinished input is undefined. */
export function readEntry(text: string): number | undefined {
  const parts = text.match(/[+-]?\d+(?:\.\d+)?/g);
  return parts ? Math.max(-1_000_000, Math.min(1_000_000, tidy(sum(parts.map(Number))))) : undefined;
}

const MAX_SITTING = 12 * 60;
/** Minutes at the table. A sitting left open overnight counts as the game's usual length. */
export function minutesPlayed(game: LiveScore, usualMinutes: number, now = Date.now()) {
  const sitting = game.resumedAt ? Math.max(0, (now - Date.parse(game.resumedAt)) / 60_000) : 0;
  return game.playedMinutes + (sitting > MAX_SITTING ? usualMinutes : sitting);
}

/** Stops the clock until the next score is entered. */
export function putAway(game: LiveScore, usualMinutes: number, now = Date.now()): LiveScore {
  return { ...game, playedMinutes: minutesPlayed(game, usualMinutes, now), resumedAt: null };
}

/** Gives every player a column: their own, their team's, or one for the whole table. */
export function seatPlayers(scoring: ScoreSettings["scoring"], players: LiveScore["players"], previous: Seat[] = []): Seat[] {
  if (scoring === "players") return players.map((player) => ({ id: player.key, name: player.name.slice(0, 40), players: [player.key] }));
  if (scoring === "shared") return [{ id: "table", name: "Everyone", players: players.map((player) => player.key) }];
  const kept = previous.filter((seat) => seat.id.startsWith("team")).map((seat) => ({ ...seat, players: seat.players.filter((key) => players.some((player) => player.key === key)) }));
  const teams = kept.length > 1 ? kept : [1, 2].map((number) => ({ id: `team${number}`, name: `Team ${number}`, players: [] as string[] }));
  for (const player of players) {
    if (teams.some((team) => team.players.includes(player.key))) continue;
    teams.reduce((smallest, team) => team.players.length < smallest.players.length ? team : smallest).players.push(player.key);
  }
  return teams;
}

/** What a finished game looks like in the play log, ready to check and save. */
export function toPlayDraft(game: LiveScore, requestId: string, usualMinutes: number, now = Date.now()): PlayDraft {
  const { settings } = game;
  const shared = settings.scoring === "shared";
  const scores = new Map(game.seats.map((seat) => [seat.id, scoreSeat(game, seat.id)]));
  const seatOf = new Map(game.seats.flatMap((seat) => seat.players.map((key) => [key, seat] as const)));
  const perPlayer = (value: (score: SeatScore) => number) => Object.fromEntries(game.players.map((player) => [player.key, String(value(scores.get(seatOf.get(player.key)!.id)!))]));
  const rounds: DraftRound[] = [];
  if (!shared && settings.rounds !== "none") {
    let last = game.rounds.length;
    while (last && !hasEntries(game.rounds[last - 1]!.cells)) last -= 1;
    for (let index = 0; index < last; index += 1) rounds.push({ key: game.rounds[index]!.id, label: `${settings.roundName} ${index + 1}`, outcome: "", scores: perPlayer((score) => score.rounds[index]!) });
    // Kept as its own line so the rounds always add up to the final score.
    if (rounds.length && [...scores.values()].some((score) => score.end)) rounds.push({ key: "end", label: padRows(settings).end.length ? "End of game" : "Starting score", outcome: "", scores: perPlayer((score) => score.end) });
  }
  return {
    requestId, gameId: game.gameId, lowestWins: settings.lowestWins, winnersChosen: false, cooperative: shared, outcome: "", rounds,
    players: game.players.map((player) => {
      const seat = seatOf.get(player.key)!;
      return { key: player.key, playerId: player.playerId, name: player.name, score: String(scores.get(seat.id)!.total), isWinner: false, placement: "", team: settings.scoring === "teams" ? seat.name : "", role: "", faction: "" };
    }),
    playTime: String(Math.min(10_080, Math.max(1, Math.round(minutesPlayed(game, usualMinutes, now))))), playedAt: "", tournamentId: "", notes: "",
  };
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  const defined = (value: Record<string, unknown>) => Object.keys(value).filter((key) => value[key] !== undefined);
  return defined(left).length === defined(right).length && defined(left).every((key) => same(left[key], right[key]));
}

const pick = <T,>(base: T, mine: T, theirs: T) => same(mine, base) ? theirs : mine;

function mergeCells(base: ScoreCells, mine: ScoreCells, theirs: ScoreCells): ScoreCells {
  const merged: ScoreCells = {};
  for (const row of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    for (const seat of new Set([...Object.keys(mine[row] ?? {}), ...Object.keys(theirs[row] ?? {})])) {
      const value = pick(base[row]?.[seat], mine[row]?.[seat], theirs[row]?.[seat]);
      if (value !== undefined) (merged[row] ??= {})[seat] = value;
    }
  }
  return merged;
}

/** Combines two phones' changes since they last agreed. Only the same box filled in twice needs a winner: this phone. */
export function mergeLiveScores(base: LiveScore, mine: LiveScore, theirs: LiveScore): LiveScore {
  const find = (game: LiveScore, id: string) => game.rounds.find((round) => round.id === id);
  const ids = [...new Set([...theirs.rounds, ...mine.rounds].map((round) => round.id))]
    .filter((id) => !find(base, id) || (find(mine, id) && find(theirs, id)))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  // Players and their places on the pad only make sense together.
  const table = pick({ players: base.players, seats: base.seats, settings: base.settings }, { players: mine.players, seats: mine.seats, settings: mine.settings }, { players: theirs.players, seats: theirs.seats, settings: theirs.settings });
  return {
    ...theirs, ...table,
    ...pick({ playedMinutes: base.playedMinutes, resumedAt: base.resumedAt }, { playedMinutes: mine.playedMinutes, resumedAt: mine.resumedAt }, { playedMinutes: theirs.playedMinutes, resumedAt: theirs.resumedAt }),
    rounds: ids.slice(0, 99).map((id) => {
      const before = find(base, id), left = find(mine, id), right = find(theirs, id);
      if (!left || !right) return (left ?? right)!;
      return { id, multiplier: pick(before?.multiplier ?? 1, left.multiplier, right.multiplier), cells: mergeCells(before?.cells ?? {}, left.cells, right.cells) };
    }),
    end: mergeCells(base.end, mine.end, theirs.end),
  };
}

export const signed = (value: number) => value < 0 ? `−${Math.abs(value)}` : `+${value}`;
const count = (value: number, word: string) => `${value} ${word}${Math.abs(value) === 1 ? "" : "s"}`;

/** Says in words what a line does. */
export function describeRow(row: ScoreRow, rows: ScoreRow[]): string {
  const points = row.points ?? 0;
  const worth = points < 0 ? `takes away ${count(-points, "point")}` : `adds ${count(points, "point")}`;
  if (row.kind === "points") return row.per === 1 && points === 1 ? "Counts as typed" : `${row.per === 1 ? "Each one" : `Every ${row.per}`} ${worth}`;
  if (row.kind === "bonus") return `${worth[0]!.toUpperCase()}${worth.slice(1)}${row.onlyOne ? ", for one player at a time" : ""}`;
  if (row.kind === "multiplier") return row.points === null ? "Multiplies by the number you type" : `Multiplies by ${points} when ticked`;
  const names = row.of.map((id) => rows.find((other) => other.id === id)?.label).filter(Boolean);
  return `${worth[0]!.toUpperCase()}${worth.slice(1)} at ${row.reach} or more${names.length ? ` from ${names.join(", ")}` : ""}`;
}

export function describeSettings(settings: ScoreSettings): string {
  const name = settings.roundName.toLocaleLowerCase();
  return [
    settings.rounds === "none" ? "One sheet" : settings.rounds === "open" ? `Any number of ${name}s` : `${settings.roundCount} ${name}${settings.roundCount === 1 ? "" : "s"}`,
    count(settings.rows.length, "line"),
    settings.scoring === "teams" ? "teams" : settings.scoring === "shared" ? "one shared score" : "",
    settings.scoring === "shared" ? "" : settings.lowestWins ? "lowest wins" : "highest wins",
    settings.target === null ? "" : `ends at ${settings.target}`,
  ].filter(Boolean).join(", ");
}

const line = (id: string, label: string, change: Partial<ScoreRow> = {}): ScoreRow => ({ id, label, kind: "points", when: "round", points: 1, per: 1, onlyOne: false, reach: 0, of: [], unmultiplied: false, ...change });
const pad = (change: Partial<ScoreSettings> & Pick<ScoreSettings, "rows">): ScoreSettings => ({ scoring: "players", lowestWins: false, rounds: "open", roundCount: 5, roundName: "Round", roundMultipliers: [], start: 0, target: null, ...change });
export const newRow = (kind: ScoreRow["kind"], when: ScoreRow["when"] = "round"): ScoreRow => line(crypto.randomUUID().slice(0, 8), "", { kind, when, points: { points: 1, bonus: 10, multiplier: 2, auto: 25 }[kind], reach: kind === "auto" ? 50 : 0, unmultiplied: kind === "auto" });

const dice = ["Ones", "Twos", "Threes", "Fours", "Fives", "Sixes"];
/** Starting points for any game. They live in the code, so nothing is added to anyone's data. */
export const STARTERS: Array<{ id: string; name: string; settings: ScoreSettings }> = [
  { id: "rounds", name: "Points each round", settings: pad({ rows: [line("points", "Points")] }) },
  { id: "sheet", name: "Add it up at the end", settings: pad({ rounds: "none", rows: [line("points", "Points"), line("coins", "Coins", { per: 3 }), line("goal", "Goal met", { kind: "bonus", points: 5 }), line("penalty", "Penalties", { points: -1 })] }) },
  { id: "target", name: "First to 100", settings: pad({ target: 100, rows: [line("points", "Points")] }) },
  { id: "low", name: "Lowest score wins", settings: pad({ rounds: "fixed", roundCount: 9, lowestWins: true, rows: [line("points", "Points")] }) },
  { id: "multiplier", name: "Rounds with doubles", settings: pad({ rows: [line("points", "Points"), line("out", "Went out first", { kind: "bonus", points: 25, onlyOne: true, unmultiplied: true }), line("double", "Double", { kind: "multiplier", points: 2 }), line("left", "Cards left", { points: -5, unmultiplied: true })] }) },
  { id: "teams", name: "Teams", settings: pad({ scoring: "teams", target: 500, roundName: "Hand", rows: [line("points", "Points"), line("bonus", "Bonus", { kind: "bonus", points: 50 }), line("penalty", "Penalties", { points: -1 })] }) },
  { id: "dice", name: "Dice sheet with a bonus", settings: pad({ rounds: "none", rows: [...dice.map((label) => line(label.toLowerCase(), label)), line("bonus", "Bonus", { kind: "auto", points: 35, reach: 63, of: dice.map((label) => label.toLowerCase()) }), line("combos", "Combinations"), line("chance", "Chance")] }) },
  { id: "countdown", name: "Count down from 501", settings: pad({ start: 501, target: 0, lowestWins: true, roundName: "Turn", rows: [line("points", "Points", { points: -1 })] }) },
  { id: "shared", name: "Everyone together", settings: pad({ scoring: "shared", rounds: "none", rows: [line("points", "Points")] }) },
];
