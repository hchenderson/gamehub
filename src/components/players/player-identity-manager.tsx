"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  claimPlayerAction,
  mergePlayersAction,
  updatePlayerProfileAction,
  type HouseholdPlayer,
} from "@/services/player-service";

interface PlayerIdentityManagerProps {
  players: HouseholdPlayer[];
  canManage: boolean;
}

export function PlayerIdentityManager({ players, canManage }: PlayerIdentityManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [sourcePlayerId, setSourcePlayerId] = useState("");
  const [targetPlayerId, setTargetPlayerId] = useState("");
  const current = players.find((player) => player.isCurrentUser);
  const [displayName, setDisplayName] = useState(current?.displayName ?? "");
  const [nickname, setNickname] = useState(current?.nickname ?? "");

  const run = (operation: () => Promise<unknown>) => {
    setError("");
    startTransition(async () => {
      try {
        await operation();
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The player identity could not be updated.");
      }
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Your household identity</CardTitle><CardDescription>Claim a migrated record or use a household-specific nickname without changing your account elsewhere.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {current ? (
            <>
              <div className="space-y-2"><Label htmlFor="playerDisplayName">Display name</Label><Input id="playerDisplayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="playerNickname">Nickname (optional)</Label><Input id="playerNickname" value={nickname} onChange={(event) => setNickname(event.target.value)} /></div>
              <Button disabled={pending || !displayName.trim()} onClick={() => run(() => updatePlayerProfileAction(current.id, { displayName, nickname }))}>Save household profile</Button>
            </>
          ) : <p className="text-sm text-muted-foreground">No player record is linked to your account yet. Claim one below.</p>}
          <div className="space-y-2 border-t pt-4">
            <p className="text-sm font-medium">Unclaimed player records</p>
            {players.filter((player) => !player.linkedUserId).map((player) => (
              <div key={player.id} className="flex items-center justify-between gap-3 rounded-md border p-2">
                <span>{player.displayName}</span>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => claimPlayerAction(player.id))}>This is me</Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {canManage && (
        <Card>
          <CardHeader><CardTitle>Merge duplicate players</CardTitle><CardDescription>Historical sessions and tournament rosters are rewritten safely, then the source record is archived.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label htmlFor="mergeSource">Duplicate source</Label><select id="mergeSource" className="h-10 w-full rounded-md border bg-background px-3" value={sourcePlayerId} onChange={(event) => setSourcePlayerId(event.target.value)}><option value="">Select a player</option>{players.map((player) => <option key={player.id} value={player.id}>{player.displayName}{player.linkedUserId ? " (linked)" : ""}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="mergeTarget">Record to keep</Label><select id="mergeTarget" className="h-10 w-full rounded-md border bg-background px-3" value={targetPlayerId} onChange={(event) => setTargetPlayerId(event.target.value)}><option value="">Select a player</option>{players.filter((player) => player.id !== sourcePlayerId).map((player) => <option key={player.id} value={player.id}>{player.displayName}</option>)}</select></div>
            <Button disabled={pending || !sourcePlayerId || !targetPlayerId} onClick={() => {
              if (window.confirm("Merge these player records? Historical references will be updated.")) run(() => mergePlayersAction({ sourcePlayerId, targetPlayerId }));
            }}>Merge records</Button>
          </CardContent>
        </Card>
      )}

      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Identity links</CardTitle><CardDescription>Links are private to this household and do not expose records from other groups.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap gap-2">{players.map((player) => <Badge key={player.id} variant={player.linkedUserId ? "default" : "outline"}>{player.displayName}: {player.linkedUserId ? "linked account" : "guest"}</Badge>)}</CardContent>
      </Card>
      {error && <p role="alert" className="text-sm text-destructive lg:col-span-2">{error}</p>}
    </div>
  );
}
