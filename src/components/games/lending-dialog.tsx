"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlayDate } from "@/components/play-date";
import { GameBox } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "@/lib/utils";
import { checkoutGameAction, getLendingOptionsAction, returnGameAction } from "@/services/game-loan-service";
import type { Game } from "@/services/game-service";

interface MemberOption { userId: string; displayName: string }

export function LendingDialog({ game }: { game: Game }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [borrowerUserId, setBorrowerUserId] = useState("external");
  const [borrowerName, setBorrowerName] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || game.activeLoanId) return;
    getLendingOptionsAction().then(setMembers).catch(() => setError("The list of household members didn't load. You can still type a name."));
  }, [game.activeLoanId, open]);

  const lend = (event: React.FormEvent) => {
    event.preventDefault();
    const member = members.find((entry) => entry.userId === borrowerUserId);
    if (!member && !borrowerName.trim()) { setError("Say who's borrowing it."); return; }
    startTransition(async () => {
      setError("");
      try {
        await checkoutGameAction(game.id, { borrowerName: member?.displayName ?? borrowerName, borrowerUserId: member?.userId ?? null, dueAt: dueAt ? new Date(`${dueAt}T12:00:00`) : null, notes });
        setOpen(false);
        router.refresh();
      } catch (caught) { setError(errorText(caught, "The loan wasn't saved. Check the return date is in the future, then try again.")); }
    });
  };
  const giveBack = () => game.activeLoanId && startTransition(async () => {
    setError("");
    try { await returnGameAction(game.id, game.activeLoanId!); setOpen(false); router.refresh(); }
    catch (caught) { setError(errorText(caught, "The game wasn't marked as returned. Try again.")); }
  });

  if (!game.canLend) return null;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline">{game.activeLoanId ? "Lent out" : "Lend"}</Button></DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader><DialogTitle>{game.activeLoanId ? `Is ${game.name} back?` : `Lend ${game.name}`}</DialogTitle><DialogDescription>{game.activeLoanId ? "The loan stays in the lending history." : "Keep track of who has it."}</DialogDescription></DialogHeader>
      {game.activeLoanId ? <div className="space-y-5">
        <div className="flex items-center gap-4"><GameBox game={game} className="w-20 shrink-0" /><div><p className="text-sm text-muted-foreground">With</p><p className="font-headline text-xl font-bold">{game.loanedTo ?? "Someone"}</p><p className="text-sm text-muted-foreground">{game.loanDueAt ? <>Due back <PlayDate iso={game.loanDueAt} /></> : "No return date"}</p></div></div>
        <FormError>{error}</FormError>
        <Button disabled={pending} onClick={giveBack}>{pending ? "Saving…" : "It's back"}</Button>
      </div> : <form onSubmit={lend} noValidate className="space-y-4">
        <Field id="loan-to" label="Who's borrowing it?"><select id="loan-to" className={selectClass} value={borrowerUserId} onChange={(event) => { setError(""); setBorrowerUserId(event.target.value); }}><option value="external">Someone else</option>{members.map((member) => <option key={member.userId} value={member.userId}>{member.displayName}</option>)}</select></Field>
        {borrowerUserId === "external" && <Field id="loan-name" label="Their name"><Input id="loan-name" className="h-11" maxLength={120} value={borrowerName} onChange={(event) => { setError(""); setBorrowerName(event.target.value); }} /></Field>}
        <Field id="loan-due" label="Due back" hint="Leave blank if there's no rush."><Input id="loan-due" type="date" className="h-11" min={new Date().toISOString().slice(0, 10)} value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></Field>
        <Field id="loan-notes" label="Notes"><Textarea id="loan-notes" rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Lend it"}</Button>
      </form>}
    </DialogContent>
  </Dialog>;
}
