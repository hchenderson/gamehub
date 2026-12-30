import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { DecodedIdToken } from "firebase-admin/auth";
import { cache } from "react";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { ACTIVE_HOUSEHOLD_COOKIE, SESSION_COOKIE } from "@/lib/auth-constants";

export { ACTIVE_HOUSEHOLD_COOKIE, SESSION_COOKIE } from "@/lib/auth-constants";

export type HouseholdRole = "owner" | "admin" | "member";

export interface HouseholdContext {
  householdId: string;
  householdName: string;
  role: HouseholdRole;
  user: DecodedIdToken;
}

export const getCurrentUser = cache(async (): Promise<DecodedIdToken | null> => {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE)?.value;
  if (!sessionCookie) return null;

  try {
    return await getAdminAuth().verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<DecodedIdToken> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireRecentUser(maxAgeSeconds = 15 * 60): Promise<DecodedIdToken> {
  const user = await requireUser();
  if (!user.auth_time || Math.floor(Date.now() / 1_000) - user.auth_time > maxAgeSeconds) {
    throw new Error("For security, sign out and sign in again before making this change.");
  }
  return user;
}

export async function requireHousehold(
  allowedRoles: HouseholdRole[] = ["owner", "admin", "member"],
): Promise<HouseholdContext> {
  const user = await requireUser();
  const db = getAdminDb();
  const cookieStore = await cookies();
  const selectedHouseholdId = cookieStore.get(ACTIVE_HOUSEHOLD_COOKIE)?.value;

  const loadHousehold = async (householdId: string) => {
    const [membership, household] = await Promise.all([
      db.collection("households").doc(householdId).collection("members").doc(user.uid).get(),
      db.collection("households").doc(householdId).get(),
    ]);
    if (!membership.exists || !household.exists || household.get("archivedAt")) return null;
    return { householdId, membership, household };
  };

  let resolved = selectedHouseholdId ? await loadHousehold(selectedHouseholdId) : null;
  if (!resolved) {
    const membershipMirrors = await db
      .collection("users")
      .doc(user.uid)
      .collection("memberships")
      .get();
    const joined = (document: FirebaseFirestore.DocumentSnapshot) => document.get("joinedAt")?.toMillis?.() ?? 0;
    const candidates = [...membershipMirrors.docs].sort((a, b) => joined(a) - joined(b))
      .map((document) => document.id)
      .filter((householdId) => householdId !== selectedHouseholdId);
    for (const householdId of candidates) {
      resolved = await loadHousehold(householdId);
      if (resolved) break;
    }
  }

  if (!resolved) redirect("/households");

  const role = resolved.membership.get("role") as HouseholdRole;
  if (!allowedRoles.includes(role)) {
    throw new Error("You do not have permission to perform this action.");
  }

  return {
    householdId: resolved.householdId,
    householdName: String(resolved.household.get("name") ?? "Household"),
    role,
    user,
  };
}
