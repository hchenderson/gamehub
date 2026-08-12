"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addGame, getBggMetadataAction, type BggGameMetadata } from "@/services/game-service";

export function BggImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bggId, setBggId] = useState("");
  const [metadata, setMetadata] = useState<BggGameMetadata | null>(null);
  const [ownershipScope, setOwnershipScope] = useState<"household" | "personal">("household");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const lookup = () => startTransition(async () => {
    setError("");
    try { setMetadata(await getBggMetadataAction(bggId)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "The metadata lookup failed."); }
  });

  const importGame = () => metadata && startTransition(async () => {
    setError("");
    try {
      await addGame({
        ...metadata,
        boxColor: "Unknown",
        isFavorite: false,
        collectionStatus: "owned",
        availability: "available",
        parentGameId: null,
        tags: [],
        ownershipScope,
      });
      setOpen(false);
      setMetadata(null);
      setBggId("");
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The game could not be imported."); }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">Import from BGG</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>BoardGameGeek import</DialogTitle><DialogDescription>Enter the numeric ID from a BoardGameGeek game URL. Imports are server-side, cached, and rate limited.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Label htmlFor="bggId">BoardGameGeek ID</Label>
          <div className="flex gap-2"><Input id="bggId" inputMode="numeric" value={bggId} onChange={(event) => setBggId(event.target.value.replace(/\D/g, ""))} /><Button disabled={pending || !bggId} onClick={lookup}>Look up</Button></div>
          {metadata && <Card><CardContent className="space-y-3 p-4"><p className="font-semibold">{metadata.name}</p><p className="text-sm text-muted-foreground">{metadata.yearPublished ?? "Year unknown"} · {metadata.minPlayers}–{metadata.maxPlayers} players · {metadata.minTime}–{metadata.maxTime} minutes</p><div className="space-y-2"><Label htmlFor="bgg-ownership">Library section</Label><select id="bgg-ownership" className="h-10 w-full rounded-md border bg-background px-3" value={ownershipScope} onChange={(event) => setOwnershipScope(event.target.value as "household" | "personal")}><option value="household">Household game</option><option value="personal">My personal game</option></select></div><Button disabled={pending} onClick={importGame}>Add {ownershipScope === "personal" ? "to my personal games" : "to household games"}</Button></CardContent></Card>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <a className="text-xs text-muted-foreground underline" href="https://boardgamegeek.com" target="_blank" rel="noreferrer">Powered by BoardGameGeek</a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
