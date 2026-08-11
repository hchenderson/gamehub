"use server";

import { Timestamp } from "firebase-admin/firestore";
import { requireHousehold } from "@/server/auth";
import { householdCollection } from "@/server/paths";

export interface HouseholdPlayer {
  id: string;
  displayName: string;
  linkedUserId?: string;
  createdAt?: string;
}

export async function getPlayers(): Promise<HouseholdPlayer[]> {
  const context = await requireHousehold();
  const snapshot = await householdCollection(context.householdId, "players")
    .where("status", "==", "active")
    .orderBy("displayName")
    .limit(500)
    .get();
  return snapshot.docs.map((document) => ({
    id: document.id,
    displayName: String(document.get("displayName")),
    linkedUserId: document.get("linkedUserId") ?? undefined,
    createdAt: document.get("createdAt") instanceof Timestamp ? document.get("createdAt").toDate().toISOString() : undefined,
  }));
}
