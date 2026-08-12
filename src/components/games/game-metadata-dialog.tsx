"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateGame, type Game } from "@/services/game-service";

export function GameMetadataDialog({ game, games }: { game: Game; games: Game[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [description, setDescription] = useState(game.description);
  const [categories, setCategories] = useState(game.categories.join(", "));
  const [tags, setTags] = useState(game.tags.join(", "));
  const [imageUrl, setImageUrl] = useState(game.imageUrl);
  const [collectionStatus, setCollectionStatus] = useState(game.collectionStatus);
  const [availability, setAvailability] = useState(game.availability);
  const [kind, setKind] = useState(game.kind);
  const [parentGameId, setParentGameId] = useState(game.parentGameId ?? "");
  const [ownershipScope, setOwnershipScope] = useState(game.ownershipScope);

  const save = () => startTransition(async () => {
    setError("");
    try {
      await updateGame(game.id, {
        description,
        categories: categories.split(",").map((value) => value.trim()).filter(Boolean),
        tags: tags.split(",").map((value) => value.trim()).filter(Boolean),
        imageUrl,
        collectionStatus,
        availability,
        kind,
        parentGameId: kind === "expansion" && parentGameId ? parentGameId : null,
        ownershipScope,
      });
      setOpen(false);
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Metadata could not be saved."); }
  });

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="sm" variant="outline">Library info</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Library information</DialogTitle><DialogDescription>Organize ownership, availability, expansions, categories, and artwork.</DialogDescription></DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2"><Label htmlFor={`description-${game.id}`}>Description</Label><Textarea id={`description-${game.id}`} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={4000} /></div>
        <div className="space-y-2"><Label htmlFor={`categories-${game.id}`}>Categories (comma separated)</Label><Input id={`categories-${game.id}`} value={categories} onChange={(event) => setCategories(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor={`tags-${game.id}`}>Tags (comma separated)</Label><Input id={`tags-${game.id}`} value={tags} onChange={(event) => setTags(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor={`image-${game.id}`}>Image URL</Label><Input id={`image-${game.id}`} type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2"><Label htmlFor={`ownership-${game.id}`}>Library section</Label>{game.canChangeOwnership ? <select id={`ownership-${game.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={ownershipScope} onChange={(event) => setOwnershipScope(event.target.value as Game["ownershipScope"])}><option value="household">Household game</option><option value="personal">Personal game</option></select> : <p className="rounded-md bg-muted p-3 text-sm">{game.ownershipScope === "personal" ? `Personal game owned by ${game.ownerDisplayName ?? "another member"}` : "Household game"}</p>}<p className="text-xs text-muted-foreground">Personal games can only be logged when their owner&apos;s linked player is included.</p></div>
          <div className="space-y-2"><Label htmlFor={`collection-${game.id}`}>Collection</Label><select id={`collection-${game.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={collectionStatus} onChange={(event) => setCollectionStatus(event.target.value as Game["collectionStatus"])}><option value="owned">Owned</option><option value="wishlist">Wishlist</option><option value="borrowed">Borrowed</option></select></div>
          <div className="space-y-2"><Label htmlFor={`availability-${game.id}`}>Availability</Label><select id={`availability-${game.id}`} disabled={Boolean(game.activeLoanId)} className="h-10 w-full rounded-md border bg-background px-3 disabled:opacity-60" value={availability} onChange={(event) => setAvailability(event.target.value as Game["availability"])}>{game.activeLoanId && <option value="loaned">Loaned out</option>}<option value="available">Available</option><option value="unavailable">Unavailable</option></select>{game.activeLoanId && <p className="text-xs text-muted-foreground">Use Loan details to return this game.</p>}</div>
          <div className="space-y-2"><Label htmlFor={`kind-${game.id}`}>Type</Label><select id={`kind-${game.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={kind} onChange={(event) => setKind(event.target.value as Game["kind"])}><option value="base">Base game</option><option value="expansion">Expansion</option></select></div>
          {kind === "expansion" && <div className="space-y-2"><Label htmlFor={`parent-${game.id}`}>Parent game</Label><select id={`parent-${game.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={parentGameId} onChange={(event) => setParentGameId(event.target.value)}><option value="">No parent selected</option>{games.filter((candidate) => candidate.id !== game.id && candidate.kind === "base").map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></div>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button disabled={pending} onClick={save}>{pending ? "Saving…" : "Save library information"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
