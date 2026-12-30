"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/utils";
import { updateGame, type Game } from "@/services/game-service";

const list = (value: string) => value.split(",").map((entry) => entry.trim()).filter(Boolean);

export function GameMetadataDialog({ game, games }: { game: Game; games: Game[] }) {
  const router = useRouter();
  const start = () => ({
    description: game.description, categories: game.categories.join(", "), tags: game.tags.join(", "), imageUrl: game.imageUrl,
    collectionStatus: game.collectionStatus, availability: game.availability, kind: game.kind, parentGameId: game.parentGameId ?? "", ownershipScope: game.ownershipScope,
  });
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(start);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const set = (change: Partial<typeof fields>) => { setError(""); setFields((current) => ({ ...current, ...change })); };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      try {
        await updateGame(game.id, { ...fields, categories: list(fields.categories), tags: list(fields.tags), parentGameId: fields.kind === "expansion" && fields.parentGameId ? fields.parentGameId : null });
        setOpen(false);
        router.refresh();
      } catch (caught) { setError(errorText(caught, "The details weren't saved. Check the picture link starts with https, then try again.")); }
    });
  };

  return <Dialog open={open} onOpenChange={(next) => { if (next) { setFields(start()); setError(""); } setOpen(next); }}>
    <DialogTrigger asChild><Button variant="outline">More details</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>{game.name}</DialogTitle><DialogDescription>Where it lives, whose it is and what goes with it.</DialogDescription></DialogHeader>
      <form onSubmit={save} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="details-collection" label="On your shelf as"><select id="details-collection" className={selectClass} value={fields.collectionStatus} onChange={(event) => set({ collectionStatus: event.target.value as Game["collectionStatus"] })}><option value="owned">Owned</option><option value="wishlist">Wishlist</option><option value="borrowed">Borrowed from someone</option></select></Field>
          <Field id="details-availability" label="Ready to play" hint={game.activeLoanId ? "It's lent out. Mark it returned to change this." : undefined}><select id="details-availability" disabled={Boolean(game.activeLoanId)} className={selectClass} value={fields.availability} onChange={(event) => set({ availability: event.target.value as Game["availability"] })}>{game.activeLoanId && <option value="loaned">Lent out</option>}<option value="available">Yes</option><option value="unavailable">Not right now</option></select></Field>
          <Field id="details-owner" label="Belongs to" hint={fields.ownershipScope === "personal" ? "The owner has to be one of the players when it's logged." : undefined}>{game.canChangeOwnership ? <select id="details-owner" className={selectClass} value={fields.ownershipScope} onChange={(event) => set({ ownershipScope: event.target.value as Game["ownershipScope"] })}><option value="household">The household</option><option value="personal">One person</option></select> : <Input id="details-owner" readOnly className="h-11 bg-muted" value={game.ownershipScope === "personal" ? game.ownerDisplayName ?? "Another member" : "The household"} />}</Field>
          <Field id="details-kind" label="Type"><select id="details-kind" className={selectClass} value={fields.kind} onChange={(event) => set({ kind: event.target.value as Game["kind"] })}><option value="base">Full game</option><option value="expansion">Expansion</option></select></Field>
          {fields.kind === "expansion" && <Field id="details-parent" label="Expands" className="sm:col-span-2"><select id="details-parent" className={selectClass} value={fields.parentGameId} onChange={(event) => set({ parentGameId: event.target.value })}><option value="">Not set</option>{games.filter((candidate) => candidate.id !== game.id && candidate.kind === "base").map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></Field>}
        </div>
        <Field id="details-description" label="Description"><Textarea id="details-description" rows={4} maxLength={4000} value={fields.description} onChange={(event) => set({ description: event.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="details-categories" label="Categories" hint="Separate with commas."><Input id="details-categories" className="h-11" placeholder="Strategy, Family" value={fields.categories} onChange={(event) => set({ categories: event.target.value })} /></Field>
          <Field id="details-tags" label="Tags" hint="Separate with commas."><Input id="details-tags" className="h-11" placeholder="Quick, Travel" value={fields.tags} onChange={(event) => set({ tags: event.target.value })} /></Field>
        </div>
        <Field id="details-image" label="Link to a picture of the box" hint="Leave blank to use the drawn box."><Input id="details-image" type="url" className="h-11" value={fields.imageUrl} onChange={(event) => set({ imageUrl: event.target.value })} /></Field>
        <FormError>{error}</FormError>
        <div className="border-t pt-4"><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
