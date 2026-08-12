"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Handshake } from "lucide-react";
import type { Game } from "@/services/game-service";
import { checkoutGameAction, getLendingOptionsAction, returnGameAction } from "@/services/game-loan-service";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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
    getLendingOptionsAction().then(setMembers).catch(() => setError("Borrower options could not be loaded."));
  }, [game.activeLoanId, open]);

  const checkout = () => startTransition(async () => {
    setError("");
    try {
      const selectedMember = members.find((member) => member.userId === borrowerUserId);
      await checkoutGameAction(game.id, {
        borrowerName: selectedMember?.displayName ?? borrowerName,
        borrowerUserId: selectedMember?.userId ?? null,
        dueAt: dueAt ? new Date(`${dueAt}T12:00:00`) : null,
        notes,
      });
      setOpen(false);
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The game could not be checked out."); }
  });

  const checkIn = () => game.activeLoanId && startTransition(async () => {
    setError("");
    try {
      await returnGameAction(game.id, game.activeLoanId!);
      setOpen(false);
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The game could not be returned."); }
  });

  if (!game.canLend) return null;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="sm" variant="outline"><Handshake className="mr-1 h-4 w-4" />{game.activeLoanId ? "Loan details" : "Lend"}</Button></DialogTrigger>
    <DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>{game.activeLoanId ? `Return ${game.name}` : `Lend ${game.name}`}</DialogTitle><DialogDescription>{game.activeLoanId ? "Check the game back into this library. Its loan history will be retained." : "Record who has the game and optionally set a return date."}</DialogDescription></DialogHeader>
      {game.activeLoanId ? <div className="space-y-4">
        <div className="rounded-md bg-muted p-3 text-sm"><p><strong>Borrower:</strong> {game.loanedTo ?? "Unknown"}</p><p><strong>Due:</strong> {game.loanDueAt ? new Date(game.loanDueAt).toLocaleDateString() : "No due date"}</p></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button disabled={pending} onClick={checkIn}>{pending ? "Returning…" : "Mark returned"}</Button>
      </div> : <div className="space-y-4">
        <div className="space-y-2"><Label htmlFor={`borrower-type-${game.id}`}>Borrower</Label><select id={`borrower-type-${game.id}`} className="h-10 w-full rounded-md border bg-background px-3" value={borrowerUserId} onChange={(event) => setBorrowerUserId(event.target.value)}><option value="external">Someone outside this household</option>{members.map((member) => <option key={member.userId} value={member.userId}>{member.displayName}</option>)}</select></div>
        {borrowerUserId === "external" && <div className="space-y-2"><Label htmlFor={`borrower-name-${game.id}`}>Borrower name</Label><Input id={`borrower-name-${game.id}`} value={borrowerName} onChange={(event) => setBorrowerName(event.target.value)} maxLength={120} /></div>}
        <div className="space-y-2"><Label htmlFor={`due-${game.id}`}>Return date (optional)</Label><Input id={`due-${game.id}`} type="date" min={new Date().toISOString().slice(0, 10)} value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor={`loan-notes-${game.id}`}>Notes</Label><Textarea id={`loan-notes-${game.id}`} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button disabled={pending || (borrowerUserId === "external" && !borrowerName.trim())} onClick={checkout}>{pending ? "Checking out…" : "Check out game"}</Button>
      </div>}
    </DialogContent>
  </Dialog>;
}
