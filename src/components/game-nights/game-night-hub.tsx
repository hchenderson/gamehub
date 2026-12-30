"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ThumbsUp } from "lucide-react";
import { GameBox } from "@/components/games/game-box";
import { GameNightForm } from "@/components/game-nights/game-night-form";
import { Header } from "@/components/header";
import { Meeple } from "@/components/meeple";
import { PlayDate } from "@/components/play-date";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import type { Game } from "@/services/game-service";
import type { HouseholdMember } from "@/services/household-service";
import { createGameNightAction, nominateGameAction, rsvpGameNightAction, setGameNightStatusAction, toggleGameNightVoteAction, updateGameNightAction, type GameNight } from "@/services/game-night-service";

interface Props { gameNights: GameNight[]; games: Game[]; members: HouseholdMember[]; currentUserId: string; canManage: boolean }
type Run = (operation: () => Promise<unknown>, onDone?: () => void) => void;

const ANSWERS = [["yes", "I'm in"], ["maybe", "Maybe"], ["no", "Can't make it"]] as const;
const ANSWER_TEXT = { yes: "Coming", maybe: "Maybe", no: "Not coming" };
const ISSUE_TEXT = { declined: "can't make it", maybe: "is only a maybe", "not-invited": "isn't invited yet", "awaiting-rsvp": "hasn't answered yet" };

function DateBlock({ iso, className }: { iso: string; className?: string }) {
  return <div className={cn("flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-md bg-gold text-gold-foreground", className)}><span className="text-sm font-semibold"><PlayDate iso={iso} variant="month" /></span><span className="font-headline text-4xl font-extrabold leading-none tracking-[-0.03em]"><PlayDate iso={iso} variant="day" /></span></div>;
}

function PlannedNight({ night, games, members, currentUserId, canManage, pending, run }: Omit<Props, "gameNights"> & { night: GameNight; pending: boolean; run: Run }) {
  const mine = night.rsvps.find((rsvp) => rsvp.userId === currentUserId);
  const [guests, setGuests] = useState(mine?.guests ?? 0);
  const [nomination, setNomination] = useState("");
  const [editing, setEditing] = useState(false);
  const [ownedAtRisk, setOwnedAtRisk] = useState<{ status: "maybe" | "no"; names: string[] } | null>(null);
  const attending = night.rsvps.filter((rsvp) => rsvp.status === "yes").reduce((total, rsvp) => total + 1 + rsvp.guests, 0);
  const memberName = (id: string) => members.find((member) => member.userId === id)?.displayName ?? night.rsvps.find((rsvp) => rsvp.userId === id)?.displayName ?? "Former member";
  const everyone = [...new Set([...night.invitedUserIds, ...night.rsvps.map((rsvp) => rsvp.userId)])];
  const votesFor = (gameId: string) => Object.values(night.votes).filter((ids) => ids.includes(gameId)).length;
  const nominated = [...night.nominations].sort((a, b) => votesFor(b.gameId) - votesFor(a.gameId) || a.gameName.localeCompare(b.gameName));
  const choices = games.filter((game) => game.isPlayable && !night.nominations.some((entry) => entry.gameId === game.id));

  const send = (status: "yes" | "maybe" | "no", acknowledged: boolean) => run(() => rsvpGameNightAction(night.id, { status, guests: status === "no" ? 0 : guests, acknowledgePersonalGameImpact: acknowledged }));
  const answer = (status: "yes" | "maybe" | "no") => {
    const names = night.nominations.filter((entry) => games.some((game) => game.id === entry.gameId && game.ownerUserId === currentUserId)).map((entry) => entry.gameName);
    if (status !== "yes" && names.length) setOwnedAtRisk({ status, names });
    else send(status, false);
  };

  return <article aria-labelledby={`night-${night.id}`} className="rounded-xl bg-card p-5 md:p-7">
    <div className="flex gap-4 md:gap-5">
      <DateBlock iso={night.startsAt} />
      <div className="min-w-0 flex-1"><h2 id={`night-${night.id}`} className="text-2xl font-extrabold leading-tight tracking-[-0.02em] md:text-3xl">{night.title}</h2>
        <p className="mt-1 text-muted-foreground"><PlayDate iso={night.startsAt} variant="time" />, {night.durationMinutes} minutes, {attending} coming</p></div>
    </div>
    {night.notes && <p className="mt-4 max-w-prose whitespace-pre-line">{night.notes}</p>}

    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-6">
        <section aria-label="Your answer"><h3 className="font-bold">Are you in?</h3>
          <div className="mt-2 grid gap-2">{ANSWERS.map(([status, label]) => <Button key={status} variant={mine?.status === status ? "default" : "outline"} aria-pressed={mine?.status === status} disabled={pending} onClick={() => answer(status)}>{label}</Button>)}</div>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm">Bringing guests</span><div className="flex items-center gap-1"><Button size="icon" variant="outline" aria-label="One fewer guest" disabled={guests <= 0} onClick={() => setGuests(guests - 1)}><Minus /></Button><output aria-label="Guests" className="w-9 text-center font-headline text-lg font-bold">{guests}</output><Button size="icon" variant="outline" aria-label="One more guest" disabled={guests >= 20} onClick={() => setGuests(guests + 1)}><Plus /></Button></div></div>
          {mine && mine.status !== "no" && guests !== mine.guests && <Button variant="secondary" className="mt-2 w-full" disabled={pending} onClick={() => answer(mine.status)}>Save guest count</Button>}
        </section>
        <section aria-label="Who's coming"><h3 className="font-bold">Who's coming</h3>
          <ul className="mt-1 divide-y">{everyone.map((id) => { const rsvp = night.rsvps.find((entry) => entry.userId === id); return <li key={id} className="flex min-h-11 items-center gap-2.5"><Meeple id={id} className={cn("h-6 w-6", (!rsvp || rsvp.status === "no") && "opacity-35")} /><span className="min-w-0 flex-1 truncate">{memberName(id)}{rsvp && rsvp.guests > 0 && rsvp.status !== "no" ? ` + ${rsvp.guests}` : ""}</span><span className="text-sm text-muted-foreground">{rsvp ? ANSWER_TEXT[rsvp.status] : "No answer"}</span></li>; })}</ul>
        </section>
      </div>

      <section aria-label="What to play"><h3 className="font-bold">Vote for what to play</h3>
        {nominated.length ? <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-4">{nominated.map((entry) => {
          const game = games.find((candidate) => candidate.id === entry.gameId); const votes = votesFor(entry.gameId); const voted = night.votes[currentUserId]?.includes(entry.gameId) ?? false;
          return <li key={entry.gameId}><GameBox game={game ?? { name: entry.gameName, boxColor: "" }} /><Button variant={voted ? "default" : "outline"} aria-pressed={voted} aria-label={`Vote for ${entry.gameName}, ${votes} ${votes === 1 ? "vote" : "votes"}`} className="mt-2 w-full" disabled={pending} onClick={() => run(() => toggleGameNightVoteAction(night.id, entry.gameId))}><ThumbsUp aria-hidden />{votes}</Button>{game?.ownershipScope === "personal" && <p className="mt-1 text-xs text-muted-foreground">{game.ownerDisplayName ?? "The owner"} must come</p>}</li>;
        })}</ul> : <p className="mt-1 text-muted-foreground">Nothing suggested yet. Put a game forward.</p>}
        {night.ownerAttendanceIssues.length > 0 && <ul className="mt-4 rounded-md bg-gold/20 px-4 py-3 text-sm">{night.ownerAttendanceIssues.map((issue) => <li key={issue.gameId}><strong>{issue.gameName}</strong> needs {issue.ownerName}, who {ISSUE_TEXT[issue.status]}.</li>)}</ul>}
        <div className="mt-4 flex gap-2"><select aria-label="Suggest a game" className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-3" value={nomination} onChange={(event) => setNomination(event.target.value)}><option value="">Suggest a game</option>{choices.map((game) => <option key={game.id} value={game.id}>{game.name}{game.ownershipScope === "personal" ? ` (${game.ownerDisplayName ?? "owner"} must come)` : ""}</option>)}</select><Button variant="outline" disabled={pending || !nomination} onClick={() => run(() => nominateGameAction(night.id, { gameId: nomination }), () => setNomination(""))}>Add</Button></div>
        <h3 className="mt-7 font-bold">Good fits for this group</h3>
        {night.recommendations.length ? <ul className="mt-1 divide-y">{night.recommendations.map((entry) => <li key={entry.gameId} className="py-2.5"><p className="font-medium">{entry.name}</p><p className="text-sm text-muted-foreground">{entry.reason.replaceAll(" · ", ", ")}</p></li>)}</ul> : <p className="mt-1 text-muted-foreground">No available game fits the people and time so far.</p>}
      </section>
    </div>

    {(canManage || night.createdBy === currentUserId) && <div className="mt-6 flex flex-wrap gap-2 border-t pt-5">
      <Button disabled={pending} onClick={() => run(() => setGameNightStatusAction(night.id, "completed"))}>Mark as done</Button>
      <Dialog open={editing} onOpenChange={setEditing}><DialogTrigger asChild><Button variant="outline">Edit</Button></DialogTrigger><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Edit game night</DialogTitle><DialogDescription>Change the time, the guest list or the notes.</DialogDescription></DialogHeader><GameNightForm night={night} members={members} pending={pending} submitLabel="Save changes" onSubmit={(fields) => run(() => updateGameNightAction(night.id, fields), () => setEditing(false))} /></DialogContent></Dialog>
      <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" className="text-destructive">Call it off</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Call off {night.title}?</AlertDialogTitle><AlertDialogDescription>It stays in the history as called off, and nobody can answer or vote anymore.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel><AlertDialogAction onClick={() => run(() => setGameNightStatusAction(night.id, "cancelled"))}>Call it off</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>}
    <AlertDialog open={ownedAtRisk !== null} onOpenChange={(open) => { if (!open) setOwnedAtRisk(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Your own games won't be there</AlertDialogTitle><AlertDialogDescription>{ownedAtRisk?.names.join(", ")} can only be played if you come.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Go back</AlertDialogCancel><AlertDialogAction onClick={() => { if (ownedAtRisk) send(ownedAtRisk.status, true); }}>Send my answer</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </article>;
}

export function GameNightHub({ gameNights, ...shared }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [planning, setPlanning] = useState(false);
  const run: Run = (operation, onDone) => { setError(""); startTransition(async () => { try { await operation(); onDone?.(); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : "That didn't save. Try again."); } }); };
  const planned = gameNights.filter((night) => night.status === "planned").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = gameNights.filter((night) => night.status !== "planned");
  const failure = error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{error}</p>;

  return <>
    <Header title="Game nights"><Dialog open={planning} onOpenChange={setPlanning}><DialogTrigger asChild><Button><Plus />Plan a night</Button></DialogTrigger><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Plan a game night</DialogTitle><DialogDescription>Everyone you invite can answer, suggest games and vote.</DialogDescription></DialogHeader>{planning && failure}<GameNightForm members={shared.members} pending={pending} submitLabel="Send invites" onSubmit={(fields) => run(() => createGameNightAction(fields), () => setPlanning(false))} /></DialogContent></Dialog></Header>
    <main className="space-y-8 px-4 py-4 md:px-8 md:py-6">
      {!planning && failure}
      {planned.length ? planned.map((night) => <PlannedNight key={night.id} night={night} pending={pending} run={run} {...shared} />) : <EmptyState title="Nothing planned"><p>Pick an evening and invite the household. Everyone can vote on what to play.</p></EmptyState>}
      {past.length > 0 && <section aria-labelledby="past-nights"><h2 id="past-nights" className="text-xl font-bold">Earlier nights</h2><ul className="mt-2 divide-y">{past.map((night) => <li key={night.id} className="flex items-baseline justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate font-medium">{night.title}</p><p className="text-sm text-muted-foreground"><PlayDate iso={night.startsAt} /></p></div><span className="whitespace-nowrap text-sm text-muted-foreground">{night.status === "cancelled" ? "Called off" : `${night.rsvps.filter((rsvp) => rsvp.status === "yes").reduce((total, rsvp) => total + 1 + rsvp.guests, 0)} came`}</span></li>)}</ul></section>}
    </main>
  </>;
}
