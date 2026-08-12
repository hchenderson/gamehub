import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

let environment: RulesTestEnvironment;
const projectId = "gamehub-rules-test";

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "households/home"), { name: "Home" });
    await setDoc(doc(db, "households/home/members/alice"), { userId: "alice", role: "owner" });
    await setDoc(doc(db, "households/home/games/game-1"), { name: "Azul" });
    await setDoc(doc(db, "households/home/games/personal-game"), { name: "Root", ownershipScope: "personal", ownerUserId: "alice" });
    await setDoc(doc(db, "households/home/gameNights/night-1"), { title: "Friday" });
    await setDoc(doc(db, "households/home/activity/activity-1"), { summary: "Added a game" });
    await setDoc(doc(db, "households/home/gameLoans/loan-1"), { gameId: "game-1", borrowerName: "Taylor" });
    await setDoc(doc(db, "households/home/sessionRevisions/revision-1"), { sessionId: "session-1", reason: "Corrected score" });
    await setDoc(doc(db, "users/alice/notifications/notification-1"), { body: "Private", readAt: null });
    await setDoc(doc(db, "feedback/feedback-1"), { userId: "alice", message: "Private" });
    await setDoc(doc(db, "analytics/metric-1"), { userId: "alice", value: 1 });
    await setDoc(doc(db, "mail/message-1"), { to: ["alice@example.com"] });
  });
});

afterAll(async () => environment.cleanup());

describe("Firestore household isolation", () => {
  it("allows a member to read household data", async () => {
    const db = environment.authenticatedContext("alice").firestore();
    await assertSucceeds(getDoc(doc(db, "households/home/games/game-1")));
  });

  it("blocks a non-member from household data", async () => {
    const db = environment.authenticatedContext("bob").firestore();
    await assertFails(getDoc(doc(db, "households/home/games/game-1")));
  });

  it("keeps personal-game metadata household-visible without exposing it outside the household", async () => {
    await assertSucceeds(getDoc(doc(environment.authenticatedContext("alice").firestore(), "households/home/games/personal-game")));
    await assertFails(getDoc(doc(environment.authenticatedContext("bob").firestore(), "households/home/games/personal-game")));
  });

  it("blocks direct browser writes even for members", async () => {
    const db = environment.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(db, "households/home/games/game-2"), { name: "Catan" }));
  });

  it("allows household members to read game nights and activity", async () => {
    const db = environment.authenticatedContext("alice").firestore();
    await assertSucceeds(getDoc(doc(db, "households/home/gameNights/night-1")));
    await assertSucceeds(getDoc(doc(db, "households/home/activity/activity-1")));
    await assertSucceeds(getDoc(doc(db, "households/home/gameLoans/loan-1")));
    await assertSucceeds(getDoc(doc(db, "households/home/sessionRevisions/revision-1")));
  });

  it("keeps user notifications private", async () => {
    await assertSucceeds(getDoc(doc(environment.authenticatedContext("alice").firestore(), "users/alice/notifications/notification-1")));
    await assertFails(getDoc(doc(environment.authenticatedContext("bob").firestore(), "users/alice/notifications/notification-1")));
  });

  it("keeps feedback private to its author", async () => {
    await assertSucceeds(getDoc(doc(environment.authenticatedContext("alice").firestore(), "feedback/feedback-1")));
    await assertFails(getDoc(doc(environment.authenticatedContext("bob").firestore(), "feedback/feedback-1")));
  });

  it("keeps operational analytics and mail private from browser clients", async () => {
    const db = environment.authenticatedContext("alice").firestore();
    await assertFails(getDoc(doc(db, "analytics/metric-1")));
    await assertFails(getDoc(doc(db, "mail/message-1")));
  });
});
