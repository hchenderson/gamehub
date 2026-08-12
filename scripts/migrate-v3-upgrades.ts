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

  const households = await db.collection("households").where("archivedAt", "==", null).get();
  for (const household of households.docs) {
    const [games, tournaments, members] = await Promise.all([
      household.ref.collection("games").get(),
      household.ref.collection("tournaments").get(),
      household.ref.collection("members").get(),
    ]);
    for (const game of games.docs) {
      const data = game.data();
      updates.push({ path: game.ref.path, data: {
        ...(!data.normalizedName ? { normalizedName: String(data.name ?? "").trim().toLocaleLowerCase().normalize("NFKC") } : {}),
        ...(data.description === undefined ? { description: "" } : {}),
        ...(data.categories === undefined ? { categories: [] } : {}),
        ...(data.tags === undefined ? { tags: [] } : {}),
        ...(data.collectionStatus === undefined ? { collectionStatus: "owned" } : {}),
        ...(data.availability === undefined ? { availability: "available" } : {}),
        ...(data.kind === undefined ? { kind: "base" } : {}),
        ...(data.parentGameId === undefined ? { parentGameId: null } : {}),
        ...(data.imageUrl === undefined ? { imageUrl: "" } : {}),
        ...(data.bggId === undefined ? { bggId: "" } : {}),
        ...(data.yearPublished === undefined ? { yearPublished: null } : {}),
      } });
    }
    for (const tournament of tournaments.docs) {
      const data = tournament.data();
      updates.push({ path: tournament.ref.path, data: {
        ...(data.format === undefined ? { format: "leaderboard" } : {}),
        ...(data.winPoints === undefined ? { winPoints: 3 } : {}),
        ...(data.drawPoints === undefined ? { drawPoints: 1 } : {}),
        ...(data.lossPoints === undefined ? { lossPoints: 0 } : {}),
        ...(data.matches === undefined ? { matches: [] } : {}),
      } });
    }
    for (const member of members.docs) {
      const linked = await household.ref.collection("players").where("linkedUserId", "==", member.id).limit(5).get();
      const active = linked.docs.find((player) => player.get("status") === "active");
      if (!member.get("playerId") && active) updates.push({ path: member.ref.path, data: { playerId: active.id } });
    }
  }

  const effective = updates.filter((update) => Object.keys(update.data).length > 0);
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", projectId, householdCount: households.size, documentUpdates: effective.length, sample: effective.slice(0, 20).map((update) => ({ path: update.path, fields: Object.keys(update.data) })) }, null, 2));

  if (apply) {
    for (let index = 0; index < effective.length; index += 400) {
      const batch = db.batch();
      effective.slice(index, index + 400).forEach((update) => batch.update(db.doc(update.path), { ...update.data, schemaVersion: 3, upgradedAt: FieldValue.serverTimestamp() }));
      await batch.commit();
    }
    console.log(`Applied ${effective.length} V3 document updates.`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
