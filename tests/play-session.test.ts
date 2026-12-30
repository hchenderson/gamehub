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
import { addPlaySession, updatePlaySession } from "@/services/play-session-service";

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
    await updatePlaySession(id, { players: [{ playerId: "guest_1", name: "Guest", score: 9, isWinner: true }] });
    expect((await household().collection("playSessions").doc(id).get()).get("players")).toEqual([
      { playerId: "guest_1", name: "Guest", score: 9, isWinner: true },
    ]);
  });
});
