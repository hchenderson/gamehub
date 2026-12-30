"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { addOrUpdateGameAction, deleteGameAction } from "@/app/games/actions";
import { GameBox } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { boxColors } from "@/lib/box-color";
import { LETTERINGS, letteringStyle } from "@/lib/lettering";
import { cn, errorText } from "@/lib/utils";
import type { Game } from "@/services/game-service";

const SWATCHES = ["Red", "Orange", "Yellow", "Green", "Dark green", "Teal", "Light blue", "Blue", "Dark blue", "Purple", "Pink", "Brown", "Tan", "Black", "Gray", "White"];
const whole = (value: string) => value.replace(/\D/g, "").slice(0, 5);

/** Adds a game, or edits one when `game` is given, with the box drawn as you type. */
export function GameDialog({ game }: { game?: Game }) {
  const router = useRouter();
  const { toast } = useToast();
  const start = () => ({
    name: game?.name ?? "", gameMechanic: game?.gameMechanic ?? "", boxColor: game?.boxColor ?? "", lettering: game?.lettering ?? "bold" as Game["lettering"],
    minPlayers: String(game?.minPlayers ?? 2), maxPlayers: String(game?.maxPlayers ?? 4), minTime: String(game?.minTime ?? 30), maxTime: String(game?.maxTime ?? 60),
    isFavorite: game?.isFavorite ?? false, ownershipScope: game?.ownershipScope ?? "household" as Game["ownershipScope"],
  });
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(start);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const set = (change: Partial<typeof fields>) => { setError(""); setFields((current) => ({ ...current, ...change })); };
  const numbers = { minPlayers: Number(fields.minPlayers), maxPlayers: Number(fields.maxPlayers), minTime: Number(fields.minTime), maxTime: Number(fields.maxTime) };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = !fields.name.trim() ? "Give the game a name."
      : !fields.gameMechanic.trim() ? "Say what kind of game it is, such as Deck building."
      : !numbers.minPlayers || !numbers.maxPlayers ? "Enter how many people can play."
      : numbers.maxPlayers < numbers.minPlayers ? "The most players can't be lower than the fewest."
      : !numbers.minTime || !numbers.maxTime ? "Enter how long it takes."
      : numbers.maxTime < numbers.minTime ? "The longest time can't be shorter than the shortest." : "";
    if (problem) { setError(problem); return; }
    startTransition(async () => {
      try {
        const { ownershipScope, ...details } = fields;
        await addOrUpdateGameAction({ ...details, ...numbers, ...(game ? {} : { ownershipScope }) } as Parameters<typeof addOrUpdateGameAction>[0], game?.id);
        toast({ title: game ? "Changes saved" : `${fields.name.trim()} is on the shelf` });
        setOpen(false);
        router.refresh();
      } catch (caught) { setError(errorText(caught, "The game wasn't saved. Check that it isn't already on your shelf, then try again.")); }
    });
  };
  // The dialog closes before leaving the page: unmounting it while open would leave the page unclickable.
  const remove = () => {
    if (!game) return;
    setOpen(false);
    startTransition(async () => {
      try { await deleteGameAction(game.id); router.push("/games"); }
      catch (caught) { setOpen(true); setError(errorText(caught, "The game wasn't removed. It may be lent out, in an active tournament, or have expansions.")); }
    });
  };
  const numberField = (name: keyof typeof numbers, label: string) => <div className="space-y-1.5"><Label htmlFor={`game-${name}`}>{label}</Label><Input id={`game-${name}`} inputMode="numeric" className="h-11 tabular-nums" value={fields[name]} onChange={(event) => set({ [name]: whole(event.target.value) })} /></div>;

  return <Dialog open={open} onOpenChange={(next) => { if (next) { setFields(start()); setError(""); } setOpen(next); }}>
    <DialogTrigger asChild><Button variant={game ? "outline" : "default"}>{game ? "Edit" : "Add a game"}</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{game ? `Edit ${game.name}` : "Add a game"}</DialogTitle><DialogDescription>{game ? "Past plays keep their scores and dates." : "The box fills in as you type."}</DialogDescription></DialogHeader>
      <form onSubmit={save} noValidate className="grid gap-6 sm:grid-cols-[11rem_1fr]">
        <div className="mx-auto w-32 sm:w-full"><GameBox game={{ name: fields.name || "Your game", boxColor: fields.boxColor, lettering: fields.lettering, imageUrl: game?.imageUrl }} details={{ ...numbers, isFavorite: fields.isFavorite }} /></div>
        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="game-name">Name</Label><Input id="game-name" maxLength={120} className="h-11" value={fields.name} onChange={(event) => set({ name: event.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="game-mechanic">Kind of game</Label><Input id="game-mechanic" className="h-11" placeholder="Deck building" value={fields.gameMechanic} onChange={(event) => set({ gameMechanic: event.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="game-color">Box color</Label>
            <div role="group" aria-label="Common box colors" className="flex flex-wrap gap-1.5">{SWATCHES.map((color) => <button key={color} type="button" title={color} aria-label={color} aria-pressed={fields.boxColor.trim().toLowerCase() === color.toLowerCase()} onClick={() => set({ boxColor: color })} className={cn("h-9 w-9 rounded-[5px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", fields.boxColor.trim().toLowerCase() === color.toLowerCase() && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ backgroundColor: boxColors(color, color).background }} />)}</div>
            <Input id="game-color" maxLength={60} className="h-11" placeholder="Or type a color" value={fields.boxColor} onChange={(event) => set({ boxColor: event.target.value })} />
          </div>
          <fieldset><legend className="mb-2 text-sm font-medium">Lettering</legend>
            <div className="grid grid-cols-3 gap-1.5">{LETTERINGS.map(({ id, label }) => { const { scale, ...style } = letteringStyle(id); return <button key={id} type="button" aria-pressed={fields.lettering === id} onClick={() => set({ lettering: id })} className={cn("flex h-11 items-center justify-center overflow-hidden whitespace-nowrap rounded-md border border-input bg-card px-1 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", fields.lettering === id && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")} style={{ ...style, fontSize: 15 * scale }}>{label}</button>; })}</div>
            {game?.imageUrl && <p className="mt-1.5 text-sm text-muted-foreground">This box shows its picture, so the lettering shows on the home shelf and at the top of the game&apos;s page.</p>}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">{numberField("minPlayers", "Fewest players")}{numberField("maxPlayers", "Most players")}{numberField("minTime", "Shortest, minutes")}{numberField("maxTime", "Longest, minutes")}</div>
          {!game && <div className="space-y-1.5"><Label htmlFor="game-owner">Belongs to</Label><select id="game-owner" className="h-11 w-full rounded-md border border-input bg-card px-3" value={fields.ownershipScope} onChange={(event) => set({ ownershipScope: event.target.value as Game["ownershipScope"] })}><option value="household">The household</option><option value="personal">Just me</option></select>{fields.ownershipScope === "personal" && <p className="text-sm text-muted-foreground">You'll have to be one of the players whenever it's logged.</p>}</div>}
          <Button type="button" variant="outline" aria-pressed={fields.isFavorite} onClick={() => set({ isFavorite: !fields.isFavorite })}><Star aria-hidden className={cn(fields.isFavorite && "fill-gold text-gold")} />{fields.isFavorite ? "Favorite" : "Make it a favorite"}</Button>
          {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-between gap-2 border-t pt-4"><Button type="submit" disabled={pending}>{pending ? "Saving…" : game ? "Save changes" : "Add to the shelf"}</Button>
            {game?.canArchive && <ConfirmButton type="button" variant="ghost" className="text-destructive" disabled={pending} title={`Remove ${game.name}?`} description="It leaves your shelf. Every play you logged with it stays in the history." action="Remove game" onConfirm={remove}>Remove game</ConfirmButton>}</div>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
