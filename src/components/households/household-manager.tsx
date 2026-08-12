"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createHouseholdAction,
  archiveHouseholdAction,
  declineHouseholdInviteAction,
  joinHouseholdAction,
  leaveHouseholdAction,
  rotateInviteCodeAction,
  renameHouseholdAction,
  revokeInviteAction,
  removeMemberAction,
  setActiveHouseholdAction,
  transferOwnershipAction,
  updateMemberRoleAction,
  type HouseholdMember,
  type HouseholdInvite,
  type HouseholdSummary,
} from "@/services/household-service";

interface HouseholdManagerProps {
  households: HouseholdSummary[];
  active?: {
    id: string;
    name: string;
    role: string;
    currentUserId: string;
    inviteCode: string | null;
    invites?: HouseholdInvite[];
    members: HouseholdMember[];
  } | null;
}

export function HouseholdManager({ households, active }: HouseholdManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState(() => (searchParams.get("invite") ?? "").trim().toUpperCase().slice(0, 8));
  const [householdName, setHouseholdName] = useState(active?.name ?? "");
  const [archiveConfirmation, setArchiveConfirmation] = useState("");
  const [error, setError] = useState("");

  const run = (operation: () => Promise<unknown>) => {
    setError("");
    startTransition(async () => {
      try {
        await operation();
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The request could not be completed.");
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Your households</CardTitle>
          <CardDescription>Switch contexts without mixing one household’s records into another.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {households.length === 0 && <p className="text-sm text-muted-foreground">Create or join your first household.</p>}
          {households.map((household) => (
            <div key={household.id} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="font-medium">{household.name}</p>
                <p className="text-xs capitalize text-muted-foreground">{household.role}</p>
              </div>
              <Button
                variant={active?.id === household.id ? "secondary" : "outline"}
                disabled={pending || active?.id === household.id}
                onClick={() => run(() => setActiveHouseholdAction(household.id))}
              >
                {active?.id === household.id ? "Active" : "Switch"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Create a household</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="householdName">Household or group name</Label>
            <Input id="householdName" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
            <Button disabled={pending || !name.trim()} onClick={() => run(() => createHouseholdAction({ name }))}>Create household</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Join a household</CardTitle><CardDescription>Ask an owner or admin for their invite code.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="inviteCode">Invite code</Label>
            <Input id="inviteCode" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} maxLength={8} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending || inviteCode.length !== 8} onClick={() => run(() => joinHouseholdAction({ inviteCode }))}>Accept and join</Button>
              <Button variant="outline" disabled={pending || inviteCode.length !== 8} onClick={() => run(() => declineHouseholdInviteAction(inviteCode))}>Decline</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {active && (
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{active.name}</CardTitle>
            <CardDescription>{active.members.length} member{active.members.length === 1 ? "" : "s"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {active.inviteCode && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3">
                <span className="text-sm">Invite code:</span>
                <code className="font-bold tracking-widest">{active.inviteCode}</code>
                {(active.role === "owner" || active.role === "admin") && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/households?invite=${active.inviteCode}`)}>Copy invite link</Button>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(rotateInviteCodeAction)}>Regenerate</Button>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => revokeInviteAction(active.inviteCode!))}>Revoke</Button>
                  </>
                )}
              </div>
            )}
            {(active.role === "owner" || active.role === "admin") && (
              <div className="grid gap-3 rounded-lg border p-4 md:grid-cols-[1fr_auto] md:items-end">
                <div className="space-y-2">
                  <Label htmlFor="activeHouseholdName">Household name</Label>
                  <Input id="activeHouseholdName" value={householdName} onChange={(event) => setHouseholdName(event.target.value)} maxLength={80} />
                </div>
                <Button disabled={pending || !householdName.trim() || householdName.trim() === active.name} onClick={() => run(() => renameHouseholdAction(householdName))}>Rename</Button>
              </div>
            )}
            {active.members.map((member) => (
              <div key={member.userId} className="flex flex-wrap items-center justify-between gap-3 border-b py-2 last:border-0">
                <div><p className="font-medium">{member.displayName}</p><p className="text-xs text-muted-foreground">{member.email}</p></div>
                <div className="flex items-center gap-2">
                  <span className="text-sm capitalize text-muted-foreground">{member.role}</span>
                  {active.role === "owner" && member.role !== "owner" && (
                    <>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => updateMemberRoleAction(member.userId, member.role === "admin" ? "member" : "admin"))}>
                        Make {member.role === "admin" ? "member" : "admin"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                          if (window.confirm(`Transfer ownership of ${active.name} to ${member.displayName}? You will become an admin.`)) {
                            run(() => transferOwnershipAction(member.userId));
                          }
                        }}
                      >
                        Make owner
                      </Button>
                    </>
                  )}
                  {member.userId !== active.currentUserId && member.role !== "owner" && (active.role === "owner" || (active.role === "admin" && member.role === "member")) && (
                    <Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => removeMemberAction(member.userId))}>Remove</Button>
                  )}
                </div>
              </div>
            ))}
            {active.role !== "owner" && (
              <div className="flex items-center justify-between gap-4 rounded-lg border border-destructive/30 p-3">
                <p className="text-sm text-muted-foreground">Leaving removes your access but preserves this household’s history.</p>
                <Button variant="destructive" disabled={pending} onClick={() => run(leaveHouseholdAction)}>Leave household</Button>
              </div>
            )}
            {active.role === "owner" && (
              <div className="space-y-3 rounded-lg border border-destructive/40 p-4">
                <div><p className="font-medium text-destructive">Archive household</p><p className="text-sm text-muted-foreground">This immediately removes member access while preserving all records for recovery.</p></div>
                <Label htmlFor="archiveConfirmation">Enter “{active.name}” to confirm</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input id="archiveConfirmation" value={archiveConfirmation} onChange={(event) => setArchiveConfirmation(event.target.value)} />
                  <Button variant="destructive" disabled={pending || archiveConfirmation !== active.name} onClick={() => run(() => archiveHouseholdAction(archiveConfirmation))}>Archive household</Button>
                </div>
              </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>
      )}
      {!active && error && <p role="alert" className="text-sm text-destructive lg:col-span-2">{error}</p>}
    </div>
  );
}
