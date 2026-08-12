"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CalendarDays, Check, Clock, Sparkles, ThumbsUp, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Game } from "@/services/game-service";
import type { HouseholdMember } from "@/services/household-service";
import {
  createGameNightAction,
  nominateGameAction,
  rsvpGameNightAction,
  setGameNightStatusAction,
  toggleGameNightVoteAction,
  updateGameNightAction,
  type GameNight,
} from "@/services/game-night-service";

interface Props { gameNights: GameNight[]; games: Game[]; members: HouseholdMember[]; currentUserId: string; canManage: boolean }

export function GameNightHub({ gameNights, games, members, currentUserId, canManage }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState(() => new Date(Date.now() + 24 * 60 * 60 * 1_000).toISOString().slice(0, 16));
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [notes, setNotes] = useState("");
  const [invitedUserIds, setInvitedUserIds] = useState(members.map((member) => member.userId));
  const [guests, setGuests] = useState<Record<string, number>>({});
  const [nominations, setNominations] = useState<Record<string, string>>({});
  const [editingNightId, setEditingNightId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStartsAt, setEditStartsAt] = useState("");
  const [editDurationMinutes, setEditDurationMinutes] = useState(180);
  const [editNotes, setEditNotes] = useState("");
  const [editInvitedUserIds, setEditInvitedUserIds] = useState<string[]>([]);

  const run = (operation: () => Promise<unknown>) => {
    setError("");
    startTransition(async () => {
      try { await operation(); router.refresh(); }
      catch (caught) { setError(caught instanceof Error ? caught.message : "The game-night update failed."); }
    });
  };

  const beginEdit = (night: GameNight) => {
    const date = new Date(night.startsAt);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    setEditingNightId(night.id);
    setEditTitle(night.title);
    setEditStartsAt(local);
    setEditDurationMinutes(night.durationMinutes);
    setEditNotes(night.notes);
    setEditInvitedUserIds(night.invitedUserIds);
  };

  const saveEdit = (nightId: string) => {
    setError("");
    startTransition(async () => {
      try {
        await updateGameNightAction(nightId, { title: editTitle, startsAt: new Date(editStartsAt), durationMinutes: editDurationMinutes, notes: editNotes, invitedUserIds: editInvitedUserIds });
        setEditingNightId(null);
        router.refresh();
      } catch (caught) { setError(caught instanceof Error ? caught.message : "The game-night update failed."); }
    });
  };

  const submitRsvp = (night: GameNight, status: "yes" | "maybe" | "no") => {
    const ownedNominations = night.nominations.filter((nomination) => games.some((game) => game.id === nomination.gameId && game.ownerUserId === currentUserId));
    const acknowledgePersonalGameImpact = status !== "yes" && ownedNominations.length > 0;
    if (acknowledgePersonalGameImpact && !window.confirm(`This will make your personal game${ownedNominations.length === 1 ? "" : "s"} unavailable for this event: ${ownedNominations.map((nomination) => nomination.gameName).join(", ")}. Continue?`)) return;
    run(() => rsvpGameNightAction(night.id, { status, guests: guests[night.id] ?? 0, acknowledgePersonalGameImpact }));
  };

  return <div className="space-y-6">
    <Card>
      <CardHeader><CardTitle>Plan a game night</CardTitle><CardDescription>Invite the household, collect RSVPs, nominate games, vote, and get recommendations based on attendance and time.</CardDescription></CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="nightTitle">Title</Label><Input id="nightTitle" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Friday game night" /></div>
        <div className="space-y-2"><Label htmlFor="nightStarts">Starts</Label><Input id="nightStarts" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="nightDuration">Available minutes</Label><Input id="nightDuration" type="number" min={15} max={1440} value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))} /></div>
        <div className="space-y-2"><Label>Invite members</Label><div className="flex flex-wrap gap-2">{members.map((member) => <Button key={member.userId} type="button" size="sm" variant={invitedUserIds.includes(member.userId) ? "default" : "outline"} onClick={() => setInvitedUserIds((current) => current.includes(member.userId) ? current.filter((id) => id !== member.userId) : [...current, member.userId])}>{member.displayName}</Button>)}</div></div>
        <div className="space-y-2 md:col-span-2"><Label htmlFor="nightNotes">Notes</Label><Textarea id="nightNotes" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
        <Button className="md:w-fit" disabled={pending || !title.trim() || !startsAt} onClick={() => run(() => createGameNightAction({ title, startsAt: new Date(startsAt), durationMinutes, notes, invitedUserIds }))}>Schedule game night</Button>
      </CardContent>
    </Card>

    {gameNights.length === 0 && <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">No game nights have been planned yet.</div>}
    <div className="grid gap-5 xl:grid-cols-2">{gameNights.map((night) => {
      const myRsvp = night.rsvps.find((rsvp) => rsvp.userId === currentUserId);
      const yesCount = night.rsvps.filter((rsvp) => rsvp.status === "yes").reduce((total, rsvp) => total + 1 + rsvp.guests, 0);
      return <Card key={night.id} className={night.status !== "planned" ? "opacity-80" : ""}>
        <CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle>{night.title}</CardTitle><CardDescription className="mt-1 flex flex-wrap gap-3"><span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" />{format(new Date(night.startsAt), "PPP p")}</span><span className="flex items-center gap-1"><Clock className="h-4 w-4" />{night.durationMinutes} min</span><span className="flex items-center gap-1"><Users className="h-4 w-4" />{yesCount} attending</span></CardDescription></div><Badge variant={night.status === "planned" ? "default" : "secondary"}>{night.status}</Badge></div></CardHeader>
        <CardContent className="space-y-5">
          {editingNightId === night.id && <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor={`edit-title-${night.id}`}>Title</Label><Input id={`edit-title-${night.id}`} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} /></div><div className="space-y-1"><Label htmlFor={`edit-start-${night.id}`}>Starts</Label><Input id={`edit-start-${night.id}`} type="datetime-local" value={editStartsAt} onChange={(event) => setEditStartsAt(event.target.value)} /></div><div className="space-y-1"><Label htmlFor={`edit-duration-${night.id}`}>Minutes</Label><Input id={`edit-duration-${night.id}`} type="number" min={15} max={1440} value={editDurationMinutes} onChange={(event) => setEditDurationMinutes(Number(event.target.value))} /></div><div className="space-y-1"><Label>Invited members</Label><div className="flex flex-wrap gap-1">{members.map((member) => <Button key={member.userId} type="button" size="sm" variant={editInvitedUserIds.includes(member.userId) ? "default" : "outline"} onClick={() => setEditInvitedUserIds((current) => current.includes(member.userId) ? current.filter((id) => id !== member.userId) : [...current, member.userId])}>{member.displayName}</Button>)}</div></div><div className="space-y-1 sm:col-span-2"><Label htmlFor={`edit-notes-${night.id}`}>Notes</Label><Textarea id={`edit-notes-${night.id}`} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} /></div><div className="flex gap-2 sm:col-span-2"><Button size="sm" disabled={pending || !editTitle.trim() || !editStartsAt} onClick={() => saveEdit(night.id)}>Save changes</Button><Button size="sm" variant="outline" disabled={pending} onClick={() => setEditingNightId(null)}>Cancel edit</Button></div></div>}
          {night.notes && <p className="text-sm">{night.notes}</p>}
          {night.ownerAttendanceIssues.length > 0 && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"><p className="font-medium">Personal-game attendance needed</p>{night.ownerAttendanceIssues.map((issue) => <p key={issue.gameId}>{issue.gameName}: {issue.ownerName} {issue.status === "declined" ? "declined" : issue.status === "maybe" ? "is tentative" : issue.status === "not-invited" ? "must be invited" : "has not responded"}.</p>)}</div>}
          {night.status === "planned" && <div className="space-y-2"><p className="text-sm font-medium">Your RSVP {myRsvp && <Badge variant="outline">{myRsvp.status}</Badge>}</p><div className="flex flex-wrap gap-2"><Input aria-label="Additional guests" className="w-28" type="number" min={0} max={20} value={guests[night.id] ?? 0} onChange={(event) => setGuests((value) => ({ ...value, [night.id]: Number(event.target.value) }))} />{(["yes", "maybe", "no"] as const).map((status) => <Button key={status} size="sm" variant={myRsvp?.status === status ? "default" : "outline"} disabled={pending} onClick={() => submitRsvp(night, status)}>{status}</Button>)}</div></div>}
          <div className="space-y-2"><p className="text-sm font-medium">Nominations and votes</p>{night.status === "planned" && <div className="flex gap-2"><select aria-label="Nominate a game" className="h-10 flex-1 rounded-md border bg-background px-3" value={nominations[night.id] ?? ""} onChange={(event) => setNominations((value) => ({ ...value, [night.id]: event.target.value }))}><option value="">Choose a game</option>{games.filter((game) => game.isPlayable).map((game) => <option key={game.id} value={game.id}>{game.name}{game.ownershipScope === "personal" ? ` · personal (${game.ownerDisplayName ?? "owner"} must attend)` : " · household"}</option>)}</select><Button variant="outline" disabled={pending || !nominations[night.id]} onClick={() => run(() => nominateGameAction(night.id, { gameId: nominations[night.id]! }))}>Nominate</Button></div>}
            <div className="flex flex-wrap gap-2">{night.nominations.map((nomination) => { const game = games.find((candidate) => candidate.id === nomination.gameId); const votes = Object.values(night.votes).filter((ids) => ids.includes(nomination.gameId)).length; const voted = night.votes[currentUserId]?.includes(nomination.gameId); return <Button key={nomination.gameId} size="sm" variant={voted ? "default" : "outline"} disabled={pending || night.status !== "planned"} onClick={() => run(() => toggleGameNightVoteAction(night.id, nomination.gameId))}><ThumbsUp className="mr-1 h-3 w-3" />{nomination.gameName}{game?.ownershipScope === "personal" ? ` · ${game.ownerDisplayName ?? "owner"} must attend` : ""} · {votes}</Button>; })}</div>
          </div>
          <div className="space-y-2 rounded-md bg-muted/50 p-3"><p className="flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4" />Best fits</p>{night.recommendations.length ? night.recommendations.map((recommendation) => <div key={recommendation.gameId} className="text-sm"><strong>{recommendation.name}</strong><span className="text-muted-foreground"> — {recommendation.reason}</span></div>) : <p className="text-sm text-muted-foreground">RSVPs or available games do not produce a match yet.</p>}</div>
          {night.status === "planned" && (canManage || night.createdBy === currentUserId) && <div className="flex gap-2"><Button size="sm" variant="outline" disabled={pending} onClick={() => beginEdit(night)}>Edit</Button><Button size="sm" disabled={pending} onClick={() => run(() => setGameNightStatusAction(night.id, "completed"))}><Check className="mr-1 h-4 w-4" />Complete</Button><Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => setGameNightStatusAction(night.id, "cancelled"))}>Cancel</Button></div>}
        </CardContent>
      </Card>;
    })}</div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
