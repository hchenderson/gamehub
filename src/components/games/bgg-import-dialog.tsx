"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GameBox, range } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { errorText } from "@/lib/utils";
import { addGame, getBggMetadataAction, type BggGameMetadata } from "@/services/game-service";

/** Takes either the number or the whole BoardGameGeek link. */
const bggNumber = (value: string) => value.match(/\/boardgame(?:expansion)?\/(\d+)/)?.[1] ?? (/^\d+$/.test(value.trim()) ? value.trim() : "");

export function BggImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [found, setFound] = useState<BggGameMetadata | null>(null);
  const [ownershipScope, setOwnershipScope] = useState<"household" | "personal">("household");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const lookUp = (event: React.FormEvent) => {
    event.preventDefault();
    const id = bggNumber(link);
    if (!id) { setError("Paste the game's BoardGameGeek link, or just its number."); return; }
    startTransition(async () => {
      setError("");
      try { setFound(await getBggMetadataAction(id)); }
      catch (caught) { setFound(null); setError(errorText(caught, "BoardGameGeek didn't answer. Try again in a minute, or add the game by hand.")); }
    });
  };
  const add = () => found && startTransition(async () => {
    setError("");
    try {
      await addGame({ ...found, boxColor: "", isFavorite: false, collectionStatus: "owned", availability: "available", parentGameId: null, tags: [], ownershipScope });
      setOpen(false); setFound(null); setLink("");
      router.refresh();
    } catch (caught) { setError(errorText(caught, "The game wasn't added. Check that it isn't already on your shelf.")); }
  });

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline">Find on BoardGameGeek</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Find on BoardGameGeek</DialogTitle><DialogDescription>It fills in the players, time and picture for you.</DialogDescription></DialogHeader>
      <form onSubmit={lookUp} noValidate><Field id="bgg-link" label="Link or number"><div className="flex gap-2"><Input id="bgg-link" className="h-11" placeholder="boardgamegeek.com/boardgame/…" value={link} onChange={(event) => { setError(""); setLink(event.target.value); }} /><Button type="submit" variant={found ? "outline" : "default"} className="h-11" disabled={pending}>Look up</Button></div></Field></form>
      {found && <div className="space-y-4 border-t pt-4">
        <div className="flex items-center gap-4"><GameBox game={{ name: found.name, boxColor: "", imageUrl: found.imageUrl }} className="w-24 shrink-0" /><div className="min-w-0"><p className="font-headline text-xl font-bold leading-tight">{found.name}</p><p className="mt-1 text-muted-foreground">{range(found.minPlayers, found.maxPlayers)} players, {range(found.minTime, found.maxTime)} minutes{found.yearPublished ? `, ${found.yearPublished}` : ""}</p></div></div>
        <Field id="bgg-owner" label="Belongs to"><select id="bgg-owner" className={selectClass} value={ownershipScope} onChange={(event) => setOwnershipScope(event.target.value as "household" | "personal")}><option value="household">The household</option><option value="personal">Just me</option></select></Field>
        <Button disabled={pending} onClick={add}>Add to the shelf</Button>
      </div>}
      <FormError>{error}</FormError>
      <a className="w-fit text-sm text-muted-foreground underline" href="https://boardgamegeek.com" target="_blank" rel="noreferrer">Powered by BoardGameGeek</a>
    </DialogContent>
  </Dialog>;
}
