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
    await setDoc(doc(db, "feedback/feedback-1"), { userId: "alice", message: "Private" });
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

  it("blocks direct browser writes even for members", async () => {
    const db = environment.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(db, "households/home/games/game-2"), { name: "Catan" }));
  });

  it("keeps feedback private to its author", async () => {
    await assertSucceeds(getDoc(doc(environment.authenticatedContext("alice").firestore(), "feedback/feedback-1")));
    await assertFails(getDoc(doc(environment.authenticatedContext("bob").firestore(), "feedback/feedback-1")));
  });
});
