import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error("Set FIREBASE_ADMIN_PROJECT_ID before running the migration.");

const credential = process.env.FIREBASE_ADMIN_CLIENT_EMAIL && process.env.FIREBASE_ADMIN_PRIVATE_KEY
  ? cert({ projectId, clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL, privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n") })
  : applicationDefault();
const app = getApps()[0] ?? initializeApp({ projectId, credential });
const db = getFirestore(app);

interface PlannedUpdate { path: string; data: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData> }

async function main() {
  const updates: PlannedUpdate[] = [];
  const invalidPersonalGames: string[] = [];
  const households = await db.collection("households").get();

  for (const household of households.docs) {
    const games = await household.ref.collection("games").get();
    for (const game of games.docs) {
      const data = game.data();
      if (data.ownershipScope === "personal" && (typeof data.ownerUserId !== "string" || !data.ownerUserId)) {
        invalidPersonalGames.push(game.ref.path);
        continue;
      }
      const update = {
        ...(data.ownershipScope === undefined ? { ownershipScope: "household" } : {}),
        ...(data.ownerUserId === undefined ? { ownerUserId: null } : {}),
        ...(data.ownerDisplayName === undefined ? { ownerDisplayName: null } : {}),
      };
      if (Object.keys(update).length) updates.push({ path: game.ref.path, data: update });
    }
  }

  console.log(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    projectId,
    householdCount: households.size,
    documentUpdates: updates.length,
    invalidPersonalGames,
    sample: updates.slice(0, 20).map((update) => ({ path: update.path, fields: Object.keys(update.data) })),
  }, null, 2));

  if (!apply) return;
  if (invalidPersonalGames.length) throw new Error("Migration stopped: repair the listed personal games before applying V4.");

  for (let index = 0; index < updates.length; index += 400) {
    const batch = db.batch();
    updates.slice(index, index + 400).forEach((update) => batch.update(db.doc(update.path), {
      ...update.data,
      schemaVersion: 4,
      upgradedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  console.log(`Applied ${updates.length} V4 game ownership updates.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
