"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Meeple } from "@/components/meeple";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/hooks/use-toast";
import { errorText } from "@/lib/utils";
import { claimPlayerAction, mergePlayersAction, updatePlayerProfileAction, type HouseholdPlayer } from "@/services/player-service";

export function PlayerIdentityManager({ players, canManage }: { players: HouseholdPlayer[]; canManage: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ block: "center" }); }, [error]);
  const [sourcePlayerId, setSourcePlayerId] = useState("");
  const [targetPlayerId, setTargetPlayerId] = useState("");
  const current = players.find((player) => player.isCurrentUser);
  const guests = players.filter((player) => !player.linkedUserId);
  const [displayName, setDisplayName] = useState(current?.displayName ?? "");
  const [nickname, setNickname] = useState(current?.nickname ?? "");
  const nameOf = (id: string) => players.find((player) => player.id === id)?.displayName ?? "";

  const run = (operation: () => Promise<unknown>, done: string, failed: string) => {
    setError("");
    startTransition(async () => {
      try { await operation(); setSourcePlayerId(""); setTargetPlayerId(""); toast({ title: done }); router.refresh(); }
      catch (caught) { setError(errorText(caught, failed)); }
    });
  };

  return <div className="space-y-4">
    <div ref={errorRef}><FormError>{error}</FormError></div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title={current ? "Your name at the table" : "Which player are you?"} description={current ? "How you show up on scores in this household." : "Pick your name and your past plays will count as yours."}>
        {current ? <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!displayName.trim()) { setError("Enter a name."); return; } run(() => updatePlayerProfileAction(current.id, { displayName, nickname }), "Name saved", "Your name wasn't saved. Someone may already be using it."); }}>
          <Field id="player-name" label="Name"><Input id="player-name" className="h-11" maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></Field>
          <Field id="player-nickname" label="Nickname" hint="Optional."><Input id="player-nickname" className="h-11" maxLength={80} value={nickname} onChange={(event) => setNickname(event.target.value)} /></Field>
          <Button type="submit" disabled={pending}>Save name</Button>
        </form> : guests.length === 0 && <p className="text-muted-foreground">There are no unclaimed players. You&apos;ll be added the first time you&apos;re in a logged play.</p>}
        {guests.length > 0 && <div className={current ? "mt-6 border-t pt-4" : ""}>
          {current && <><h3 className="font-semibold">Are any of these you?</h3><p className="mt-1 text-sm text-muted-foreground">These players don&apos;t have an account yet.</p></>}
          <ul className="mt-2 divide-y">{guests.map((player) => <li key={player.id} className="flex min-h-14 items-center gap-3 py-2"><Meeple id={player.id} className="h-6 w-6" /><span className="min-w-0 flex-1 truncate font-medium">{player.displayName}</span><ConfirmButton size="sm" variant="outline" disabled={pending} title={`Are you ${player.displayName}?`} description={`${player.displayName}'s plays and wins will be linked to your account.`} action="Yes, that's me" onConfirm={() => run(() => claimPlayerAction(player.id), `You're ${player.displayName}`, "That player wasn't linked. If you already have a name here, ask a household admin to merge the two.")}>That&apos;s me</ConfirmButton></li>)}</ul>
        </div>}
      </Panel>

      {canManage && <Panel title="Same person listed twice?" description="Merge them, and every play and tournament moves to the one you keep.">
        <div className="space-y-4">
          <Field id="merge-source" label="Extra name"><select id="merge-source" className={selectClass} value={sourcePlayerId} onChange={(event) => { setSourcePlayerId(event.target.value); if (event.target.value === targetPlayerId) setTargetPlayerId(""); }}><option value="">Choose a player</option>{players.map((player) => <option key={player.id} value={player.id}>{player.displayName}{player.linkedUserId ? " (has an account)" : ""}</option>)}</select></Field>
          <Field id="merge-target" label="Name to keep"><select id="merge-target" className={selectClass} value={targetPlayerId} onChange={(event) => setTargetPlayerId(event.target.value)}><option value="">Choose a player</option>{players.filter((player) => player.id !== sourcePlayerId).map((player) => <option key={player.id} value={player.id}>{player.displayName}{player.linkedUserId ? " (has an account)" : ""}</option>)}</select></Field>
          <ConfirmButton disabled={pending || !sourcePlayerId || !targetPlayerId} title={`Merge ${nameOf(sourcePlayerId)} into ${nameOf(targetPlayerId)}?`} description={`All of ${nameOf(sourcePlayerId)}'s plays will count for ${nameOf(targetPlayerId)}. This can't be undone.`} action="Merge players" onConfirm={() => run(() => mergePlayersAction({ sourcePlayerId, targetPlayerId }), "Players merged", "The players weren't merged. They may have played against each other. If only one has an account, keep that one.")}>Merge players</ConfirmButton>
        </div>
      </Panel>}
    </div>
  </div>;
}
