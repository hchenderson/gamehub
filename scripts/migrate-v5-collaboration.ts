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
  const invalidActiveLoans: string[] = [];
  const households = await db.collection("households").get();
  for (const household of households.docs) {
    const [games, sessions] = await Promise.all([
      household.ref.collection("games").get(),
      household.ref.collection("playSessions").get(),
    ]);
    for (const game of games.docs) {
      const data = game.data();
      if (data.availability === "loaned" && !data.activeLoanId) invalidActiveLoans.push(game.ref.path);
      const update = {
        ...(data.activeLoanId === undefined ? { activeLoanId: null } : {}),
        ...(data.loanedTo === undefined ? { loanedTo: null } : {}),
        ...(data.loanDueAt === undefined ? { loanDueAt: null } : {}),
      };
      if (Object.keys(update).length) updates.push({ path: game.ref.path, data: update });
    }
    for (const session of sessions.docs) {
      const data = session.data();
      const update = {
        ...(data.resultType === undefined ? { resultType: "competitive" } : {}),
        ...(data.cooperativeOutcome === undefined ? { cooperativeOutcome: null } : {}),
        ...(data.rounds === undefined ? { rounds: [] } : {}),
      };
      if (Object.keys(update).length) updates.push({ path: session.ref.path, data: update });
    }
  }
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", projectId, householdCount: households.size, documentUpdates: updates.length, invalidActiveLoans, sample: updates.slice(0, 20).map((update) => ({ path: update.path, fields: Object.keys(update.data) })) }, null, 2));
  if (!apply) return;
  if (invalidActiveLoans.length) throw new Error("Migration stopped: legacy games marked loaned need an active loan record or must be reset to available.");
  for (let index = 0; index < updates.length; index += 400) {
    const batch = db.batch();
    updates.slice(index, index + 400).forEach((update) => batch.update(db.doc(update.path), { ...update.data, schemaVersion: 5, upgradedAt: FieldValue.serverTimestamp() }));
    await batch.commit();
  }
  console.log(`Applied ${updates.length} V5 collaboration updates.`);
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
