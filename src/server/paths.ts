import "server-only";

import { getAdminDb } from "@/lib/firebase/admin";

export function householdRef(householdId: string) {
  return getAdminDb().collection("households").doc(householdId);
}

export function householdCollection(householdId: string, collectionName: string) {
  return householdRef(householdId).collection(collectionName);
}
