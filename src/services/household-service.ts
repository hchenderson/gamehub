"use server";

import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ACTIVE_HOUSEHOLD_COOKIE,
  requireHousehold,
  requireRecentUser,
  requireUser,
  type HouseholdRole,
} from "@/server/auth";
import {
  householdCreateSchema,
  householdUpdateSchema,
  inviteCodeSchema,
} from "@/schemas/domain";
import { recordActivity } from "@/server/activity";
import { enforceRateLimit } from "@/server/rate-limit";

export interface HouseholdSummary {
  id: string;
  name: string;
  role: HouseholdRole;
  joinedAt: string;
  inviteCode?: string;
}

export interface HouseholdMember {
  userId: string;
  displayName: string;
  email: string;
  role: HouseholdRole;
  joinedAt: string;
}

export interface HouseholdInvite {
  code: string;
  active: boolean;
  createdAt: string;
  expiresAt: string;
}

function createInviteCode() {
  return randomBytes(6)
    .toString("base64url")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 8)
    .toUpperCase()
    .padEnd(8, "X");
}

function timestampToIso(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : new Date(0).toISOString();
}

export async function listHouseholds(): Promise<HouseholdSummary[]> {
  const user = await requireUser();
  const snapshot = await getAdminDb()
    .collection("users")
    .doc(user.uid)
    .collection("memberships")
    .get();

  // Sorted here because a Firestore sort would leave out any membership without a join date.
  return snapshot.docs.filter((document) => !document.get("archivedAt")).map((document) => ({
    id: document.id,
    name: String(document.get("householdName") ?? "Household"),
    role: document.get("role") as HouseholdRole,
    joinedAt: timestampToIso(document.get("joinedAt")),
  })).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.name.localeCompare(b.name));
}

export async function getHouseholdNavigation() {
  const households = await listHouseholds();
  const selected = (await cookies()).get(ACTIVE_HOUSEHOLD_COOKIE)?.value;
  const activeId = households.some((household) => household.id === selected)
    ? selected
    : households[0]?.id;
  return { households, activeId: activeId ?? null };
}

export async function createHouseholdAction(input: { name: string }) {
  const user = await requireUser();
  await enforceRateLimit({ key: `household-create_${user.uid}`, limit: 5, windowMs: 60 * 60 * 1_000 });
  const { name } = householdCreateSchema.parse(input);
  const db = getAdminDb();
  const household = db.collection("households").doc();
  const inviteCode = createInviteCode();
  const invite = db.collection("householdInvites").doc(inviteCode);
  const batch = db.batch();
  const now = FieldValue.serverTimestamp();

  batch.set(household, {
    name,
    createdBy: user.uid,
    ownerId: user.uid,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  });
  batch.set(household.collection("members").doc(user.uid), {
    userId: user.uid,
    displayName: user.name ?? user.email ?? "Member",
    email: user.email ?? "",
    role: "owner",
    playerId: user.uid,
    joinedAt: now,
  });
  batch.set(db.collection("users").doc(user.uid), {
    displayName: user.name ?? user.email ?? "Member",
    email: user.email ?? "",
    photoURL: user.picture ?? null,
    updatedAt: now,
  }, { merge: true });
  batch.set(db.collection("users").doc(user.uid).collection("memberships").doc(household.id), {
    householdId: household.id,
    householdName: name,
    role: "owner",
    joinedAt: now,
  });
  batch.set(household.collection("players").doc(user.uid), {
    displayName: user.name ?? user.email ?? "Member",
    normalizedName: String(user.name ?? user.email ?? "Member").trim().toLocaleLowerCase().normalize("NFKC"),
    linkedUserId: user.uid,
    status: "active",
    createdAt: now,
    updatedAt: now,
  });
  batch.set(invite, {
    code: inviteCode,
    householdId: household.id,
    householdName: name,
    createdBy: user.uid,
    createdAt: now,
    expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000),
    active: true,
  });

  await batch.commit();
  await recordActivity({
    householdId: household.id,
    actorId: user.uid,
    actorName: String(user.name ?? user.email ?? "Member"),
    type: "household.created",
    summary: `created ${name}`,
    targetType: "household",
    targetId: household.id,
  });
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_HOUSEHOLD_COOKIE, household.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function joinHouseholdAction(input: { inviteCode: string }) {
  const user = await requireUser();
  await enforceRateLimit({ key: `household-join_${user.uid}`, limit: 10, windowMs: 15 * 60 * 1_000 });
  const inviteCode = inviteCodeSchema.parse(input.inviteCode);
  const db = getAdminDb();
  const inviteRef = db.collection("householdInvites").doc(inviteCode);

  const householdId = await db.runTransaction(async (transaction) => {
    const invite = await transaction.get(inviteRef);
    if (!invite.exists || invite.get("active") !== true) {
      throw new Error("That invite is invalid or has been disabled.");
    }
    const expiresAt = invite.get("expiresAt") as Timestamp | undefined;
    if (!expiresAt || expiresAt.toMillis() < Date.now()) {
      throw new Error("That invite has expired.");
    }

    const targetHouseholdId = String(invite.get("householdId"));
    const householdName = String(invite.get("householdName") ?? "Household");
    const householdRef = db.collection("households").doc(targetHouseholdId);
    const household = await transaction.get(householdRef);
    if (!household.exists || household.get("archivedAt")) {
      throw new Error("That household is no longer available.");
    }

    const memberRef = householdRef.collection("members").doc(user.uid);
    const membershipRef = db.collection("users").doc(user.uid).collection("memberships").doc(targetHouseholdId);
    const playerRef = householdRef.collection("players").doc(user.uid);
    const [existingMember, existingMembership, existingPlayer] = await transaction.getAll(
      memberRef,
      membershipRef,
      playerRef,
    );
    const existingRole = existingMember.get("role") as HouseholdRole | undefined;
    const role: HouseholdRole = existingRole && ["owner", "admin", "member"].includes(existingRole)
      ? existingRole
      : "member";
    const now = FieldValue.serverTimestamp();
    transaction.set(memberRef, {
      userId: user.uid,
      displayName: user.name ?? user.email ?? "Member",
      email: user.email ?? "",
      role,
      playerId: existingMember.get("playerId") ?? user.uid,
      joinedAt: existingMember.get("joinedAt") ?? now,
    }, { merge: true });
    transaction.set(membershipRef, {
      householdId: targetHouseholdId,
      householdName,
      role,
      joinedAt: existingMembership.get("joinedAt") ?? existingMember.get("joinedAt") ?? now,
    }, { merge: true });
    transaction.set(playerRef, {
      displayName: user.name ?? user.email ?? "Member",
      normalizedName: String(user.name ?? user.email ?? "Member").trim().toLocaleLowerCase().normalize("NFKC"),
      linkedUserId: user.uid,
      status: "active",
      createdAt: existingPlayer.get("createdAt") ?? now,
      updatedAt: now,
    }, { merge: true });
    transaction.set(inviteRef.collection("responses").doc(user.uid), {
      userId: user.uid,
      displayName: user.name ?? user.email ?? "Member",
      status: "accepted",
      respondedAt: now,
    }, { merge: true });
    return targetHouseholdId;
  });

  const members = await db.collection("households").doc(householdId).collection("members").get();
  await recordActivity({
    householdId,
    actorId: user.uid,
    actorName: String(user.name ?? user.email ?? "Member"),
    type: "household.joined",
    summary: "joined the household",
    targetType: "member",
    targetId: user.uid,
    notifyUserIds: members.docs.map((document) => document.id),
  });

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_HOUSEHOLD_COOKIE, householdId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function setActiveHouseholdAction(householdId: string) {
  const user = await requireUser();
  const household = getAdminDb().collection("households").doc(householdId);
  const [membership, householdDocument] = await Promise.all([household.collection("members").doc(user.uid).get(), household.get()]);
  if (!membership.exists || !householdDocument.exists || householdDocument.get("archivedAt")) throw new Error("That household is not available to your account.");

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_HOUSEHOLD_COOKIE, householdId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  revalidatePath("/", "layout");
}

export async function getActiveHouseholdDetails() {
  const context = await requireHousehold();
  const db = getAdminDb();
  const [membersSnapshot, inviteSnapshot] = await Promise.all([
    db.collection("households").doc(context.householdId).collection("members").orderBy("joinedAt").get(),
    db.collection("householdInvites")
      .where("householdId", "==", context.householdId)
      .where("active", "==", true)
      .limit(20)
      .get(),
  ]);

  const members: HouseholdMember[] = membersSnapshot.docs.map((document) => ({
    userId: document.id,
    displayName: String(document.get("displayName") ?? "Member"),
    email: String(document.get("email") ?? ""),
    role: document.get("role") as HouseholdRole,
    joinedAt: timestampToIso(document.get("joinedAt")),
  }));

  return {
    id: context.householdId,
    name: context.householdName,
    role: context.role,
    currentUserId: context.user.uid,
    inviteCode: ["owner", "admin"].includes(context.role) ? inviteSnapshot.docs[0]?.id ?? null : null,
    invites: ["owner", "admin"].includes(context.role) ? inviteSnapshot.docs.map((document) => ({
      code: document.id,
      active: document.get("active") === true,
      createdAt: timestampToIso(document.get("createdAt")),
      expiresAt: timestampToIso(document.get("expiresAt")),
    } satisfies HouseholdInvite)) : [],
    members,
  };
}

export async function renameHouseholdAction(name: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const parsed = householdUpdateSchema.parse({ name });
  const db = getAdminDb();
  const householdRef = db.collection("households").doc(context.householdId);
  const members = await householdRef.collection("members").get();
  const batch = db.batch();
  const now = FieldValue.serverTimestamp();
  batch.update(householdRef, { name: parsed.name, updatedAt: now, updatedBy: context.user.uid });
  members.docs.forEach((member) => {
    batch.set(db.collection("users").doc(member.id).collection("memberships").doc(context.householdId), {
      householdName: parsed.name,
      updatedAt: now,
    }, { merge: true });
  });
  const invites = await db.collection("householdInvites").where("householdId", "==", context.householdId).where("active", "==", true).get();
  invites.docs.forEach((invite) => batch.update(invite.ref, { householdName: parsed.name, updatedAt: now }));
  await batch.commit();
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "household.renamed",
    summary: `renamed the household to ${parsed.name}`,
    targetType: "household",
    targetId: context.householdId,
    notifyUserIds: members.docs.map((member) => member.id),
  });
  revalidatePath("/", "layout");
}

export async function archiveHouseholdAction(confirmation: string) {
  await requireRecentUser();
  const context = await requireHousehold(["owner"]);
  if (confirmation.trim() !== context.householdName) throw new Error("Enter the household name exactly to archive it.");
  const db = getAdminDb();
  const householdRef = db.collection("households").doc(context.householdId);
  const [members, invites] = await Promise.all([
    householdRef.collection("members").get(),
    db.collection("householdInvites").where("householdId", "==", context.householdId).where("active", "==", true).get(),
  ]);
  const batch = db.batch();
  const now = FieldValue.serverTimestamp();
  batch.update(householdRef, { archivedAt: now, archivedBy: context.user.uid, updatedAt: now });
  members.docs.forEach((member) => batch.set(
    db.collection("users").doc(member.id).collection("memberships").doc(context.householdId),
    { archivedAt: now, updatedAt: now },
    { merge: true },
  ));
  invites.docs.forEach((invite) => batch.update(invite.ref, { active: false, revokedAt: now, revokedBy: context.user.uid }));
  await batch.commit();
  (await cookies()).delete(ACTIVE_HOUSEHOLD_COOKIE);
  revalidatePath("/", "layout");
  redirect("/households");
}

export async function updateMemberRoleAction(userId: string, role: "admin" | "member") {
  const context = await requireHousehold(["owner"]);
  const db = getAdminDb();
  const memberRef = db.collection("households").doc(context.householdId).collection("members").doc(userId);
  const member = await memberRef.get();
  if (!member.exists) throw new Error("Member not found.");
  if (member.get("role") === "owner") throw new Error("The household owner role cannot be changed.");
  const batch = db.batch();
  batch.update(memberRef, { role, updatedAt: FieldValue.serverTimestamp(), updatedBy: context.user.uid });
  batch.set(db.collection("users").doc(userId).collection("memberships").doc(context.householdId), { role, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await batch.commit();
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "member.role_changed",
    summary: `changed ${String(member.get("displayName") ?? "a member")} to ${role}`,
    targetType: "member",
    targetId: userId,
    notifyUserIds: [userId],
  });
  revalidatePath("/households");
}

export async function transferOwnershipAction(userId: string) {
  await requireRecentUser();
  const context = await requireHousehold(["owner"]);
  if (userId === context.user.uid) throw new Error("You already own this household.");
  const db = getAdminDb();
  const householdRef = db.collection("households").doc(context.householdId);
  const currentOwnerRef = householdRef.collection("members").doc(context.user.uid);
  const nextOwnerRef = householdRef.collection("members").doc(userId);
  await db.runTransaction(async (transaction) => {
    const [currentOwner, nextOwner] = await transaction.getAll(currentOwnerRef, nextOwnerRef);
    if (!currentOwner.exists || currentOwner.get("role") !== "owner") {
      throw new Error("Household ownership has changed. Refresh and try again.");
    }
    if (!nextOwner.exists) throw new Error("The new owner must be a household member.");

    const now = FieldValue.serverTimestamp();
    transaction.update(currentOwnerRef, { role: "admin", updatedAt: now, updatedBy: context.user.uid });
    transaction.update(nextOwnerRef, { role: "owner", updatedAt: now, updatedBy: context.user.uid });
    transaction.set(db.collection("users").doc(context.user.uid).collection("memberships").doc(context.householdId), { role: "admin", updatedAt: now }, { merge: true });
    transaction.set(db.collection("users").doc(userId).collection("memberships").doc(context.householdId), { role: "owner", updatedAt: now }, { merge: true });
    transaction.update(householdRef, { ownerId: userId, updatedAt: now, updatedBy: context.user.uid });
  });
  revalidatePath("/", "layout");
}

export async function removeMemberAction(userId: string) {
  const context = await requireHousehold(["owner", "admin"]);
  if (userId === context.user.uid) throw new Error("Use the leave-household action for your own membership.");
  const db = getAdminDb();
  const memberRef = db.collection("households").doc(context.householdId).collection("members").doc(userId);
  const member = await memberRef.get();
  if (!member.exists) throw new Error("Member not found.");
  const targetRole = member.get("role") as HouseholdRole;
  if (targetRole === "owner" || (context.role === "admin" && targetRole === "admin")) {
    throw new Error("You cannot remove that household role.");
  }
  const batch = db.batch();
  batch.delete(memberRef);
  batch.delete(db.collection("users").doc(userId).collection("memberships").doc(context.householdId));
  await batch.commit();
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "member.removed",
    summary: `removed ${String(member.get("displayName") ?? "a member")}`,
    targetType: "member",
    targetId: userId,
    notifyUserIds: [userId],
  });
  revalidatePath("/households");
}

export async function leaveHouseholdAction() {
  const context = await requireHousehold();
  if (context.role === "owner") {
    throw new Error("Transfer ownership before leaving this household.");
  }
  const db = getAdminDb();
  const batch = db.batch();
  batch.delete(db.collection("households").doc(context.householdId).collection("members").doc(context.user.uid));
  batch.delete(db.collection("users").doc(context.user.uid).collection("memberships").doc(context.householdId));
  await batch.commit();
  (await cookies()).delete(ACTIVE_HOUSEHOLD_COOKIE);
  revalidatePath("/", "layout");
  redirect("/households");
}

export async function rotateInviteCodeAction() {
  const context = await requireHousehold(["owner", "admin"]);
  const db = getAdminDb();
  const previous = await db.collection("householdInvites")
    .where("householdId", "==", context.householdId)
    .where("active", "==", true)
    .get();
  const code = createInviteCode();
  const batch = db.batch();
  previous.docs.forEach((document) => batch.update(document.ref, { active: false }));
  batch.set(db.collection("householdInvites").doc(code), {
    code,
    householdId: context.householdId,
    householdName: context.householdName,
    createdBy: context.user.uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 60 * 60 * 1000),
    active: true,
  });
  await batch.commit();
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "invite.rotated",
    summary: "regenerated the household invite link",
    targetType: "invite",
    targetId: code,
  });
  revalidatePath("/households");
}

export async function revokeInviteAction(code: string) {
  const context = await requireHousehold(["owner", "admin"]);
  const parsed = inviteCodeSchema.parse(code);
  const reference = getAdminDb().collection("householdInvites").doc(parsed);
  const invite = await reference.get();
  if (!invite.exists || invite.get("householdId") !== context.householdId) throw new Error("Invite not found.");
  await reference.update({ active: false, revokedAt: FieldValue.serverTimestamp(), revokedBy: context.user.uid });
  await recordActivity({
    householdId: context.householdId,
    actorId: context.user.uid,
    actorName: String(context.user.name ?? context.user.email ?? "Member"),
    type: "invite.revoked",
    summary: "revoked a household invitation",
    targetType: "invite",
    targetId: parsed,
  });
  revalidatePath("/households");
}

export async function declineHouseholdInviteAction(inviteCode: string) {
  const user = await requireUser();
  const code = inviteCodeSchema.parse(inviteCode);
  const reference = getAdminDb().collection("householdInvites").doc(code);
  const invite = await reference.get();
  if (!invite.exists || invite.get("active") !== true) throw new Error("That invitation is no longer available.");
  await reference.collection("responses").doc(user.uid).set({
    userId: user.uid,
    displayName: user.name ?? user.email ?? "Member",
    status: "declined",
    respondedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}
