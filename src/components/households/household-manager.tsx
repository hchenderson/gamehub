"use client";

import { errorText } from "@/lib/utils";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Panel } from "@/components/ui/panel";
import { Meeple } from "@/components/meeple";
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
  const [copied, setCopied] = useState(false);

  const run = (operation: () => Promise<unknown>) => {
    setError("");
    startTransition(async () => {
      try {
        await operation();
        router.refresh();
      } catch (caught) {
        setError(errorText(caught, "The request could not be completed."));
      }
    });
  };

  const canManage = active?.role === "owner" || active?.role === "admin";
  return <div className="space-y-6">
    {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{error}</p>}
    {active && <>
      <Panel title="Members" description={active.members.length === 1 ? "Just you so far. Share the invite link to add your family or group." : `${active.members.length} people share these games and plays.`}>
        <ul className="divide-y">{active.members.map((member) => <li key={member.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <Meeple id={member.userId} className="h-9 w-9" />
          <div className="min-w-0 flex-1 basis-40"><p className="truncate font-semibold">{member.displayName}{member.userId === active.currentUserId && <span className="font-normal text-muted-foreground"> (you)</span>}</p><p className="truncate text-sm text-muted-foreground">{member.email}</p></div>
          <span className="capitalize text-muted-foreground">{member.role}</span>
          {active.role === "owner" && member.role !== "owner" && <><Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => updateMemberRoleAction(member.userId, member.role === "admin" ? "member" : "admin"))}>Make {member.role === "admin" ? "member" : "admin"}</Button>
            <ConfirmButton size="sm" variant="outline" disabled={pending} title={`Make ${member.displayName} the owner?`} description={`They take over ${active.name} and you become an admin.`} action="Make owner" onConfirm={() => run(() => transferOwnershipAction(member.userId))}>Make owner</ConfirmButton></>}
          {member.userId !== active.currentUserId && member.role !== "owner" && (active.role === "owner" || (active.role === "admin" && member.role === "member")) && <ConfirmButton size="sm" variant="ghost" className="text-destructive" disabled={pending} title={`Remove ${member.displayName}?`} description="They lose access to this household. Their past plays stay in the history." action="Remove" onConfirm={() => run(() => removeMemberAction(member.userId))}>Remove</ConfirmButton>}
        </li>)}</ul>
        {active.inviteCode && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-muted p-4"><p className="mr-auto">Invite code <code className="ml-2 font-headline text-xl font-extrabold tracking-[0.12em]">{active.inviteCode}</code></p>
          {canManage && <><Button variant="outline" onClick={() => void navigator.clipboard.writeText(`${window.location.origin}/households?invite=${active.inviteCode}`).then(() => setCopied(true), () => setError("The link couldn't be copied. Share the code instead."))}>{copied ? "Link copied" : "Copy invite link"}</Button><Button variant="ghost" disabled={pending} onClick={() => run(rotateInviteCodeAction)}>New code</Button><Button variant="ghost" disabled={pending} onClick={() => run(() => revokeInviteAction(active.inviteCode!))}>Turn off</Button></>}
        </div>}
        {canManage && !active.inviteCode && <Button className="mt-4" variant="outline" disabled={pending} onClick={() => run(rotateInviteCodeAction)}>Create an invite code</Button>}
      </Panel>
      {canManage && <Panel title="Name"><form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); run(() => renameHouseholdAction(householdName)); }}><Input aria-label="Household name" className="h-11 max-w-sm flex-1" value={householdName} onChange={(event) => setHouseholdName(event.target.value)} maxLength={80} /><Button type="submit" disabled={pending || !householdName.trim() || householdName.trim() === active.name}>Rename</Button></form></Panel>}
    </>}

    {households.length > 1 && <Panel title="Your households" description="Each one keeps its own games, players and plays."><ul className="divide-y">{households.map((household) => <li key={household.id} className="flex items-center justify-between gap-4 py-3"><div><p className="font-semibold">{household.name}</p><p className="text-sm capitalize text-muted-foreground">{household.role}</p></div>{active?.id === household.id ? <span className="text-muted-foreground">Open now</span> : <Button variant="outline" disabled={pending} onClick={() => run(() => setActiveHouseholdAction(household.id))}>Switch</Button>}</li>)}</ul></Panel>}

    <div className="grid gap-6 md:grid-cols-2">
      <Panel title="Join a household" description="Enter the 8-character code someone shared with you."><Label htmlFor="inviteCode">Invite code</Label><Input id="inviteCode" className="mt-1.5 h-11 font-headline text-lg font-bold tracking-[0.12em] md:text-lg" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} maxLength={8} /><div className="mt-3 flex flex-wrap gap-2"><Button disabled={pending || inviteCode.length !== 8} onClick={() => run(() => joinHouseholdAction({ inviteCode }))}>Join</Button><Button variant="ghost" disabled={pending || inviteCode.length !== 8} onClick={() => run(() => declineHouseholdInviteAction(inviteCode))}>Decline</Button></div></Panel>
      <Panel title="Start a new household" description="For a separate group with its own shelf."><Label htmlFor="householdName">Name</Label><Input id="householdName" className="mt-1.5 h-11" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} /><Button className="mt-3" disabled={pending || !name.trim()} onClick={() => run(() => createHouseholdAction({ name }))}>Create household</Button></Panel>
    </div>

    {active && active.role !== "owner" && <Panel tone="danger" title={`Leave ${active.name}`} description="You lose access. Your past plays stay in the household's history."><ConfirmButton variant="destructive" disabled={pending} title={`Leave ${active.name}?`} description="You'll need a new invite to come back." action="Leave" onConfirm={() => run(leaveHouseholdAction)}>Leave household</ConfirmButton></Panel>}
    {active?.role === "owner" && <Panel tone="danger" title={`Archive ${active.name}`} description="Everyone loses access right away. The records are kept so they can be recovered."><Label htmlFor="archiveConfirmation">Type “{active.name}” to confirm</Label><div className="mt-1.5 flex flex-wrap gap-2"><Input id="archiveConfirmation" className="h-11 max-w-sm flex-1" value={archiveConfirmation} onChange={(event) => setArchiveConfirmation(event.target.value)} /><Button variant="destructive" disabled={pending || archiveConfirmation !== active.name} onClick={() => run(() => archiveHouseholdAction(archiveConfirmation))}>Archive household</Button></div></Panel>}
  </div>;
}
