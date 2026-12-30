import type { AddGameData } from "@/services/game-service";

export const MAX_CSV_GAMES = 500;
export const CSV_TEMPLATE = [
  "Name,Kind of game,Min players,Max players,Min minutes,Max minutes,Box color,Favorite,Year,Status",
  "Example Game,Deck building,2,4,30,60,Teal,Yes,2020,Owned",
].join("\r\n");

export type CsvGame = Omit<AddGameData, "ownershipScope" | "parentGameId" | "availability">;
export interface CsvRow {
  /** Line number in the file, for pointing someone back to it. */
  line: number;
  game: CsvGame | null;
  name: string;
  /** Why this row can't be added. */
  problem?: string;
  /** Details the file didn't have, which were filled with a usual value. */
  guessed: string[];
  /** Off by default because the file says the game isn't owned. */
  notOwned?: boolean;
}

/** Splits CSV text into cells, allowing quotes, line breaks inside quotes, and comma, semicolon or tab separators. */
export function parseCsv(text: string): Array<{ line: number; cells: string[] }> {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = source.split("\n").find((line) => line.trim()) ?? "";
  const unquoted = firstLine.replace(/"[^"]*"/g, "");
  const separator = [",", ";", "\t"].reduce((best, candidate) => unquoted.split(candidate).length > unquoted.split(best).length ? candidate : best);
  const rows: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [], cell = "", quoted = false, line = 1, startLine = 1;
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) rows.push({ line: startLine, cells });
    cells = []; cell = "";
  };
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]!;
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else { if (character === "\n") line += 1; cell += character; }
    } else if (character === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (character === separator) { cells.push(cell.trim()); cell = ""; }
    else if (character === "\n") { endRow(); line += 1; startLine = line; }
    else cell += character;
  }
  endRow();
  return rows;
}

// Headings as people write them, plus the ones in a BoardGameGeek collection export. Compared as lowercase letters only.
const COLUMNS = {
  name: ["name", "game", "gamename", "title", "boardgame", "objectname"],
  mechanic: ["kindofgame", "kind", "type", "gamemechanic", "mechanic", "mechanics", "gametype", "genre"],
  players: ["players", "playercount", "numberofplayers", "numplayers"],
  minPlayers: ["minplayers", "minimumplayers", "fewestplayers", "playersmin"],
  maxPlayers: ["maxplayers", "maximumplayers", "mostplayers", "playersmax"],
  time: ["time", "minutes", "playtime", "playingtime", "duration", "length", "timeminutes"],
  minTime: ["minminutes", "mintime", "minplaytime", "minplayingtime", "minimumtime", "shortestminutes"],
  maxTime: ["maxminutes", "maxtime", "maxplaytime", "maxplayingtime", "maximumtime", "longestminutes"],
  color: ["boxcolor", "boxcolour", "color", "colour"],
  favorite: ["favorite", "favourite", "isfavorite"],
  year: ["year", "yearpublished", "published"],
  status: ["status", "collectionstatus"],
  own: ["own", "owned"],
  wishlist: ["wishlist"],
  itemType: ["itemtype"],
  categories: ["categories", "category"],
  tags: ["tags"],
  description: ["description"],
  bggId: ["objectid", "bggid", "boardgamegeekid"],
  imageUrl: ["imageurl", "image", "picture"],
} as const;
type Column = keyof typeof COLUMNS;

const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");
const yes = (value: string) => /^(yes|y|true|1|x|✓|★)$/i.test(value);
const list = (value: string, size: number, length: number) => value.split(/[;,|]/).map((entry) => entry.trim().slice(0, length)).filter(Boolean).slice(0, size);

/** Reads "2-4", "2 to 4", "45 min", "1.5 hours" or "3+". Zero means unknown, as BoardGameGeek uses it. */
function readRange(value: string): { low?: number; high?: number } {
  const hours = /\d\s*(h\b|hr|hour)/i.test(value);
  const found = (value.match(/\d+(?:[.,]\d+)?/g) ?? []).map((entry) => Math.round(Number(entry.replace(",", ".")) * (hours ? 60 : 1))).filter((entry) => entry > 0);
  if (!found.length) return {};
  if (found.length === 1 && value.includes("+")) return { low: found[0] };
  return { low: found[0], high: found.at(-1) };
}

export function readGames(text: string): { rows: CsvRow[]; error?: string } {
  const [header, ...body] = parseCsv(text);
  if (!header) return { rows: [], error: "That file is empty." };
  const headings = header.cells.map(letters);
  const position = Object.fromEntries((Object.keys(COLUMNS) as Column[]).map((column) => [column, headings.findIndex((heading) => (COLUMNS[column] as readonly string[]).includes(heading))])) as Record<Column, number>;
  if (position.name < 0) return { rows: [], error: "I couldn't find a Name column. The first row needs headings, and one of them should be Name." };
  if (!body.length) return { rows: [], error: "The file has headings but no games under them." };
  if (body.length > MAX_CSV_GAMES) return { rows: [], error: `That file has ${body.length} games. Split it into files of ${MAX_CSV_GAMES} or fewer.` };

  const rows = body.map(({ line, cells }): CsvRow => {
    const read = (column: Column) => position[column] < 0 ? "" : cells[position[column]] ?? "";
    const name = read("name");
    const guessed: string[] = [];
    const fail = (problem: string): CsvRow => ({ line, name: name || `Line ${line}`, game: null, problem, guessed: [] });
    if (!name) return fail("It has no name.");
    if (name.length > 120) return fail("The name is longer than 120 characters.");

    const pair = (both: Column, low: Column, high: Column, usual: [number, number], limit: number, label: string): [number, number] | string => {
      const range = readRange(read(both));
      const first = readRange(read(low)).low, last = readRange(read(high)).high;
      const min = first ?? range.low ?? last, max = last ?? range.high ?? (range.low === undefined ? first : undefined);
      if (min === undefined && max === undefined) { guessed.push(label); return usual; }
      if (max === undefined) guessed.push(label);
      const pairValues: [number, number] = [min ?? max!, max ?? Math.max(min!, usual[1])];
      if (pairValues[0] > pairValues[1]) return `The lowest number of ${label} is higher than the highest.`;
      return pairValues[1] > limit ? `It can't have more than ${limit} ${label}.` : pairValues;
    };
    const players = pair("players", "minPlayers", "maxPlayers", [2, 4], 100, "players");
    if (typeof players === "string") return fail(players);
    const time = pair("time", "minTime", "maxTime", [30, 60], 10_080, "minutes");
    if (typeof time === "string") return fail(time);

    const status = letters(read("status"));
    const wishlist = status.startsWith("wish") || yes(read("wishlist"));
    const ownsValue = read("own");
    const owned = !ownsValue || yes(ownsValue);
    const year = Number(read("year").match(/^\d{4}$/)?.[0]);
    const mechanic = read("mechanic").slice(0, 120);
    if (!mechanic) guessed.push("kind of game");
    const image = read("imageUrl"), bggId = read("bggId");
    return {
      line, name, guessed,
      ...(!owned && !wishlist ? { notOwned: true } : {}),
      game: {
        name, gameMechanic: mechanic || "Board game",
        minPlayers: players[0], maxPlayers: players[1], minTime: time[0], maxTime: time[1],
        boxColor: read("color").slice(0, 60), isFavorite: yes(read("favorite")),
        collectionStatus: wishlist && !(ownsValue && owned) ? "wishlist" : status.startsWith("borrow") ? "borrowed" : "owned",
        kind: /expansion/i.test(read("itemType")) || /^expansion$/i.test(mechanic) ? "expansion" : "base",
        yearPublished: year >= 1800 && year <= new Date().getFullYear() + 5 ? year : null,
        categories: list(read("categories"), 20, 60), tags: list(read("tags"), 30, 40),
        description: read("description").slice(0, 4_000),
        bggId: /^\d+$/.test(bggId) ? bggId : "", imageUrl: /^https?:\/\/\S+\.\S+$/i.test(image) ? image : "",
      },
    };
  });
  return { rows };
}

export const gameKey = (name: string) => name.trim().toLocaleLowerCase().normalize("NFKC");

/** Splits a long list so each request stays well under the server's size limit. */
export function inBatches<T>(items: T[], maxItems = 100, maxCharacters = 120_000): T[][] {
  const batches: T[][] = [];
  let size = Infinity;
  for (const item of items) {
    const length = JSON.stringify(item).length;
    if (!batches.length || batches.at(-1)!.length >= maxItems || size + length > maxCharacters) { batches.push([]); size = 0; }
    batches.at(-1)!.push(item);
    size += length;
  }
  return batches;
}
