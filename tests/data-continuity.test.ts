import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/auth", () => ({
  requireUser: async () => ({ uid: "owner-uid", name: "Owner" }),
  requireHousehold: async () => ({
    householdId: "home",
    householdName: "Home",
    role: "owner",
    user: { uid: "owner-uid", name: "Owner" },
  }),
}));

import { getAdminDb } from "@/lib/firebase/admin";
import { importGamesAction, updateGame } from "@/services/game-service";
import { checkoutGameAction } from "@/services/game-loan-service";
import { mergePlayersAction } from "@/services/player-service";
import { getStatisticsData } from "@/services/statistics-service";
import { addPlaySession as savePlay, deletePlaySession, updatePlaySession, type AddPlaySessionData } from "@/services/play-session-service";

type PlayInput = Pick<AddPlaySessionData, "gameId" | "playTime" | "players"> & Partial<AddPlaySessionData>;
const addPlaySession = (input: PlayInput) => savePlay({ resultType: "competitive", cooperativeOutcome: null, rounds: [], ...input });

const household = () => getAdminDb().collection("households").doc("home");

beforeEach(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Run this suite against the Firestore emulator.");
  await getAdminDb().recursiveDelete(household());
  await household().collection("games").doc("game-1").set({ name: "Azul", archivedAt: null });
  await household().collection("players").doc("owner-uid").set({ displayName: "Owner", status: "active", linkedUserId: "owner-uid" });
  await household().collection("players").doc("guest_1").set({ displayName: "Guest", status: "active", linkedUserId: null });
});

describe("saving play sessions", () => {
  it("saves linked, guest and new players when optional fields are blank", async () => {
    const id = await addPlaySession({
      gameId: "game-1",
      playTime: 45,
      players: [
        { playerId: "owner-uid", name: "Owner", score: 10, isWinner: true },
        { playerId: "guest_1", name: "Guest", score: 7, isWinner: false },
        { name: "Newcomer", score: 3, isWinner: false },
      ],
    });
    const players = (await household().collection("playSessions").doc(id).get()).get("players");
    expect(players).toEqual([
      { playerId: "owner-uid", userId: "owner-uid", name: "Owner", score: 10, isWinner: true },
      { playerId: "guest_1", name: "Guest", score: 7, isWinner: false },
      { playerId: expect.stringMatching(/^guest_[0-9a-f]{24}$/), name: "Newcomer", score: 3, isWinner: false },
    ]);
  });

  it("keeps placement and team when they are entered", async () => {
    const id = await addPlaySession({
      gameId: "game-1",
      playTime: 45,
      players: [{ playerId: "guest_1", name: "Guest", score: 7, isWinner: true, placement: 1, team: " Blue " }],
    });
    expect((await household().collection("playSessions").doc(id).get()).get("players")).toEqual([
      { playerId: "guest_1", name: "Guest", score: 7, isWinner: true, placement: 1, team: "Blue" },
    ]);
  });

  it("saves edited players when optional fields are blank", async () => {
    const id = await addPlaySession({
      gameId: "game-1",
      playTime: 45,
      players: [{ playerId: "guest_1", name: "Guest", score: 7, isWinner: true, placement: 1, team: "Blue" }],
    });
    await updatePlaySession(id, { players: [{ playerId: "guest_1", name: "Guest", score: 9, isWinner: true }], playedAt: "2026-01-02T18:00:00Z", revisionReason: "Wrong score" });
    expect((await household().collection("playSessions").doc(id).get()).get("players")).toEqual([
      { playerId: "guest_1", name: "Guest", score: 9, isWinner: true },
    ]);
  });
});

describe("correcting and archiving play sessions", () => {
  const input = { gameId: "game-1", playTime: 45, players: [{ playerId: "guest_1", name: "Guest", score: 7, isWinner: true }] };

  it("stores the previous version when a play is edited or deleted", async () => {
    const id = await addPlaySession(input);
    await updatePlaySession(id, { players: [{ ...input.players[0]!, score: 9 }], playedAt: "2026-01-02T18:00:00Z", revisionReason: "Wrong score" });
    await deletePlaySession(id);
    const session = await household().collection("playSessions").doc(id).get();
    expect(session.get("players")[0].score).toBe(9);
    expect(session.get("archivedAt")).not.toBeNull();
    const revisions = await household().collection("sessionRevisions").where("sessionId", "==", id).get();
    expect(revisions.docs.map((revision) => [revision.get("action"), revision.get("before").players[0].score]).sort()).toEqual([["archived", 9], ["updated", 7]]);
  });

  it("keeps the recorded date when an edit does not include one", async () => {
    const id = await addPlaySession({ ...input, playedAt: "2026-01-02T18:00:00Z" });
    await updatePlaySession(id, { playTime: 50, revisionReason: "Wrong length" });
    const session = await household().collection("playSessions").doc(id).get();
    expect(session.get("playTime")).toBe(50);
    expect(session.get("playedAt").toDate().toISOString()).toBe("2026-01-02T18:00:00.000Z");
  });
});

describe("merging duplicate players", () => {
  beforeEach(async () => {
    await household().collection("players").doc("guest_2").set({ displayName: "Guest Two", status: "active", linkedUserId: null });
    await household().collection("players").doc("guest_3").set({ displayName: "Third", status: "active", linkedUserId: null });
  });

  it("moves scores, rounds, standings and champions without changing results", async () => {
    const rounds = [{ label: "Round 1", cooperativeOutcome: null, results: [{ playerIndex: 0, score: 4, isWinner: false }, { playerIndex: 1, score: 6, isWinner: true }] }];
    await household().collection("playSessions").doc("play-1").set({
      archivedAt: null, rounds,
      players: [{ playerId: "guest_3", name: "Third", score: 4, isWinner: false }, { playerId: "guest_1", name: "Guest", score: 6, isWinner: true, team: "Blue" }],
    });
    await household().collection("tournaments").doc("cup").set({
      archivedAt: null, status: "Completed", playerIds: ["guest_1", "guest_3"], playerNames: ["Guest", "Third"],
      matches: [{ id: "m1", playerIds: ["guest_1", "guest_3"], scores: { guest_1: 9, guest_3: 4 }, winnerId: "guest_1", status: "completed" }],
      finalStandings: [{ playerId: "guest_1", name: "Guest", wins: 1 }, { playerId: "guest_3", name: "Third", wins: 0 }], championPlayerIds: ["guest_1"],
    });

    await mergePlayersAction({ sourcePlayerId: "guest_1", targetPlayerId: "guest_2" });

    const play = await household().collection("playSessions").doc("play-1").get();
    expect(play.get("players")).toEqual([
      { playerId: "guest_3", name: "Third", score: 4, isWinner: false },
      { playerId: "guest_2", name: "Guest Two", score: 6, isWinner: true, team: "Blue" },
    ]);
    expect(play.get("rounds")).toEqual(rounds);
    const cup = await household().collection("tournaments").doc("cup").get();
    expect(cup.get("playerIds")).toEqual(["guest_2", "guest_3"]);
    expect(cup.get("matches")[0]).toMatchObject({ playerIds: ["guest_2", "guest_3"], scores: { guest_2: 9, guest_3: 4 }, winnerId: "guest_2" });
    expect(cup.get("finalStandings")[0]).toEqual({ playerId: "guest_2", name: "Guest Two", wins: 1 });
    expect(cup.get("championPlayerIds")).toEqual(["guest_2"]);
    const revisions = await household().collection("sessionRevisions").where("sessionId", "==", "play-1").get();
    expect(revisions.docs[0]!.get("before").players[1].playerId).toBe("guest_1");
    expect((await household().collection("players").doc("guest_1").get()).get("status")).toBe("merged");
  });

  it.each([
    ["play", "playSessions", { players: [{ playerId: "guest_1", score: 1 }, { playerId: "guest_2", score: 2 }] }],
    ["tournament", "tournaments", { playerIds: ["guest_1", "guest_2"], playerNames: ["Guest", "Guest Two"] }],
  ])("refuses, and writes nothing, when both took part in the same %s", async (_label, collection, data) => {
    const reference = household().collection(collection).doc("shared");
    await reference.set({ ...data, archivedAt: null });
    await expect(mergePlayersAction({ sourcePlayerId: "guest_1", targetPlayerId: "guest_2" })).rejects.toThrow(/cannot be merged/);
    expect((await reference.get()).data()).toEqual({ ...data, archivedAt: null });
    expect((await household().collection("playerMerges").get()).empty).toBe(true);
    expect((await household().collection("players").doc("guest_1").get()).get("status")).toBe("active");
  });
});

describe("editing older games", () => {
  it("allows a game that never had a box color", async () => {
    await household().collection("games").doc("old").set({ name: "Old", gameMechanic: "Cards", minPlayers: 2, maxPlayers: 4, minTime: 10, maxTime: 20, isFavorite: false, archivedAt: null });
    await updateGame("old", { isFavorite: true });
    expect((await household().collection("games").doc("old").get()).get("isFavorite")).toBe(true);
  });
});

describe("lending older games", () => {
  it("allows a game saved before availability was tracked", async () => {
    await checkoutGameAction("game-1", { borrowerName: "Neighbor", borrowerUserId: null, dueAt: null, notes: "" });
    expect((await household().collection("games").doc("game-1").get()).get("activeLoanId")).toBeTruthy();
  });
});

describe("correcting a play whose tournament was removed", () => {
  it("keeps the play linked and saves the correction", async () => {
    const players = [{ playerId: "guest_1", name: "Guest", score: 7, isWinner: true }];
    const id = await addPlaySession({ gameId: "game-1", playTime: 45, players });
    await household().collection("tournaments").doc("cup").set({ status: "Active", gameIds: ["game-1"], playerIds: ["guest_1"], archivedAt: new Date() });
    await household().collection("playSessions").doc(id).update({ tournamentId: "cup" });
    await updatePlaySession(id, { playTime: 50, revisionReason: "Ran longer" });
    const saved = await household().collection("playSessions").doc(id).get();
    expect([saved.get("tournamentId"), saved.get("playTime")]).toEqual(["cup", 50]);
  });
});

describe("choosing the lettering on a box", () => {
  it("saves a style without touching the rest of the game", async () => {
    const reference = household().collection("games").doc("game-1");
    await reference.update({ gameMechanic: "Drafting", boxColor: "Blue", minPlayers: 2, maxPlayers: 4, minTime: 30, maxTime: 45 });
    await updateGame("game-1", { lettering: "western" });
    expect((await reference.get()).data()).toMatchObject({ name: "Azul", boxColor: "Blue", lettering: "western" });
    await updateGame("game-1", { boxColor: "Red" });
    expect((await reference.get()).get("lettering")).toBe("western");
  });
});

describe("adding up one person's wins", () => {
  it("covers every household and plays from before a name was claimed", async () => {
    const db = getAdminDb();
    const other = db.collection("households").doc("away");
    const memberships = db.collection("users").doc("owner-uid").collection("memberships");
    await db.recursiveDelete(other);
    await Promise.all([memberships.doc("home").set({ role: "owner" }), memberships.doc("away").set({ role: "member" })]);
    await other.collection("players").doc("guest_me").set({ displayName: "Me", status: "active", linkedUserId: "owner-uid" });
    const play = (players: unknown[]) => ({ gameId: "g", gameNameSnapshot: "Moss", playTime: 30, playedAt: new Date(), archivedAt: null, players });
    const rival = { playerId: "guest_1", name: "Guest", score: 1, isWinner: false };
    await household().collection("playSessions").add(play([{ playerId: "owner-uid", userId: "owner-uid", name: "Owner", score: 9, isWinner: true }, rival]));
    await other.collection("playSessions").add(play([{ playerId: "guest_me", name: "Me", score: 9, isWinner: true }, rival]));
    await other.collection("playSessions").add(play([{ playerId: "guest_me", name: "Me", score: 0, isWinner: false }, { ...rival, isWinner: true }]));
    await other.collection("playSessions").add(play([{ ...rival, isWinner: true }]));
    const mine = await getStatisticsData({ scope: "personal" });
    expect([mine.sessions.length, mine.wins, mine.winRate]).toEqual([3, 2, 67]);
    expect((await getStatisticsData()).sessions).toHaveLength(1);
  });
});

describe("uploading a list of games", () => {
  it("adds new games, leaves existing ones alone and is safe to repeat", async () => {
    const game = (name: string) => ({ name, gameMechanic: "Board game", minPlayers: 2, maxPlayers: 4, minTime: 30, maxTime: 60 });
    const list = [game("AZUL"), game("Moss"), game("moss"), game("Vesper")];
    expect(await importGamesAction(list, "household")).toEqual({ added: 2, skipped: 2 });
    expect(await importGamesAction(list, "household")).toEqual({ added: 0, skipped: 4 });
    const saved = await household().collection("games").get();
    expect(saved.docs.map((document) => document.get("name")).sort()).toEqual(["Azul", "Moss", "Vesper"]);
    expect(saved.docs.find((document) => document.get("name") === "Moss")!.data()).toMatchObject({ normalizedName: "moss", ownershipScope: "household", createdBy: "owner-uid", archivedAt: null });
    expect(await importGamesAction([game("Moss")], "personal")).toEqual({ added: 1, skipped: 0 });
    await expect(importGamesAction([game("Fine"), { ...game("Bad"), maxPlayers: 1 }], "household")).rejects.toThrow();
    expect((await household().collection("games").get()).size).toBe(4);
  });
});
