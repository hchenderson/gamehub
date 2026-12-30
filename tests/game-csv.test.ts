import { describe, expect, it } from "vitest";
import { CSV_TEMPLATE, inBatches, parseCsv, readGames } from "@/lib/game-csv";
import { gameInputSchema } from "@/schemas/domain";

describe("reading a list of games", () => {
  it("handles quotes, line breaks in cells and other separators", () => {
    expect(parseCsv('\uFEFFName,Notes\r\n"Salt, ""Fine"" & Co","two\nlines"\r\n\r\nMoss,x').map((row) => [row.line, ...row.cells]))
      .toEqual([[1, "Name", "Notes"], [2, 'Salt, "Fine" & Co', "two\nlines"], [5, "Moss", "x"]]);
    expect(parseCsv("Name;Players\nMoss;2-4")[1]!.cells).toEqual(["Moss", "2-4"]);
  });
  it("reads the starter file and passes the server's own check", () => {
    const { rows } = readGames(CSV_TEMPLATE);
    expect(rows[0]).toMatchObject({ guessed: [], game: { name: "Example Game", minPlayers: 2, maxPlayers: 4, minTime: 30, maxTime: 60, boxColor: "Teal", isFavorite: true, yearPublished: 2020 } });
    expect(gameInputSchema.safeParse(rows[0]!.game).success).toBe(true);
  });
  it("needs only a name, and says what it filled in", () => {
    const { rows } = readGames("Title\nMoss\n");
    expect(rows[0]!.guessed).toEqual(["players", "minutes", "kind of game"]);
    expect(gameInputSchema.safeParse(rows[0]!.game).success).toBe(true);
  });
  it("reads ranges and hours the way people write them", () => {
    const { rows } = readGames("Game,Players,Time\nA,2 to 5,1-2 hours\nB,3+,45 min\nC,1,90");
    expect(rows.map((row) => [row.game!.minPlayers, row.game!.maxPlayers, row.game!.minTime, row.game!.maxTime])).toEqual([[2, 5, 60, 120], [3, 4, 45, 45], [1, 1, 90, 90]]);
    expect(rows[1]!.guessed).toContain("players");
  });
  it("reads a BoardGameGeek export", () => {
    const { rows } = readGames("objectname,objectid,own,wishlist,minplayers,maxplayers,playingtime,maxplaytime,minplaytime,yearpublished,itemtype\nMoss,12,1,0,1,4,30,30,20,2019,standalone\nMoss Deluxe,13,0,1,0,0,0,0,0,0,expansion\nOld One,14,0,0,2,2,10,10,10,1990,standalone");
    expect(rows[0]!.game).toMatchObject({ bggId: "12", collectionStatus: "owned", minTime: 20, maxTime: 30, kind: "base" });
    expect(rows[1]!.game).toMatchObject({ collectionStatus: "wishlist", kind: "expansion", yearPublished: null, minPlayers: 2 });
    expect(rows.map((row) => Boolean(row.notOwned))).toEqual([false, false, true]);
  });
  it("explains rows and files it can't use", () => {
    expect(readGames("Name,Min players,Max players\n,2,4\nMoss,5,2").rows.map((row) => row.problem)).toEqual(["It has no name.", "The lowest number of players is higher than the highest."]);
    expect(readGames("").error).toBeTruthy();
    expect(readGames("Color\nRed").error).toContain("Name column");
  });
  it("splits long lists by count and size", () => {
    expect(inBatches(Array.from({ length: 250 }, () => "x")).map((batch) => batch.length)).toEqual([100, 100, 50]);
    expect(inBatches(["a".repeat(80_000), "b".repeat(80_000)])).toHaveLength(2);
  });
});
