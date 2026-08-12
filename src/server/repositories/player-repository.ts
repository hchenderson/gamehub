import "server-only";

import { createHash } from "node:crypto";
import type { Transaction } from "firebase-admin/firestore";
import { householdCollection } from "@/server/paths";

export interface PlayerReferenceInput {
  playerId?: string;
  name: string;
  score?: number;
  isWinner?: boolean;
  placement?: number;
  team?: string;
  role?: string;
  faction?: string;
}

export interface ResolvedPlayerReference {
  playerId: string;
  userId?: string;
  name: string;
  score: number;
  isWinner: boolean;
  placement?: number;
  team?: string;
  role?: string;
  faction?: string;
}

export function normalizePlayerName(name: string) {
  return name.trim().toLocaleLowerCase().normalize("NFKC");
}

function guestPlayerId(normalizedName: string) {
  return `guest_${createHash("sha256").update(normalizedName).digest("hex").slice(0, 24)}`;
}

export async function resolvePlayersInTransaction(
  transaction: Transaction,
  householdId: string,
  inputs: PlayerReferenceInput[],
): Promise<ResolvedPlayerReference[]> {
  const playersCollection = householdCollection(householdId, "players");
  const candidates = inputs.map((input) => {
    const normalizedName = normalizePlayerName(input.name);
    const playerId = input.playerId ?? guestPlayerId(normalizedName);
    return { input, normalizedName, playerId, ref: playersCollection.doc(playerId) };
  });
  const documents = await transaction.getAll(...candidates.map((candidate) => candidate.ref));

  return candidates.map((candidate, index) => {
    const document = documents[index]!;
    if (candidate.input.playerId && !document.exists) {
      throw new Error(`Player ${candidate.input.name} is not part of this household.`);
    }
    if (!document.exists) {
      transaction.create(candidate.ref, {
        displayName: candidate.input.name.trim(),
        normalizedName: candidate.normalizedName,
        linkedUserId: null,
        status: "active",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } else if (document.get("status") !== "active") {
      throw new Error(`Player ${candidate.input.name} is archived.`);
    }

    return {
      playerId: candidate.playerId,
      userId: document.exists ? document.get("linkedUserId") ?? undefined : undefined,
      name: document.exists ? String(document.get("displayName")) : candidate.input.name.trim(),
      score: candidate.input.score ?? 0,
      isWinner: candidate.input.isWinner ?? false,
      placement: candidate.input.placement,
      team: candidate.input.team?.trim() || undefined,
      role: candidate.input.role?.trim() || undefined,
      faction: candidate.input.faction?.trim() || undefined,
    };
  });
}
