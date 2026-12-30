"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Meeple } from "@/components/meeple";
import { cn } from "@/lib/utils";
import type { GameNight } from "@/services/game-night-service";
import type { HouseholdMember } from "@/services/household-service";

export interface GameNightFields { title: string; startsAt: Date; durationMinutes: number; notes: string; invitedUserIds: string[] }

const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const tomorrowEvening = () => { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(19, 0, 0, 0); return date; };

export function GameNightForm({ night, members, pending, submitLabel, onSubmit }: { night?: GameNight; members: HouseholdMember[]; pending: boolean; submitLabel: string; onSubmit: (fields: GameNightFields) => void }) {
  const [title, setTitle] = useState(night?.title ?? "");
  const [startsAt, setStartsAt] = useState(() => toLocalInput(night ? new Date(night.startsAt) : tomorrowEvening()));
  const [durationMinutes, setDurationMinutes] = useState(night?.durationMinutes ?? 180);
  const [notes, setNotes] = useState(night?.notes ?? "");
  const [invited, setInvited] = useState(night?.invitedUserIds ?? members.map((member) => member.userId));

  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); onSubmit({ title, startsAt: new Date(startsAt), durationMinutes, notes, invitedUserIds: invited }); }}>
    <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="night-title">Name</Label><Input id="night-title" required maxLength={120} className="h-11" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Friday game night" /></div>
    <div className="space-y-1.5"><Label htmlFor="night-start">Starts</Label><Input id="night-start" required type="datetime-local" className="h-11" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></div>
    <div className="space-y-1.5"><Label htmlFor="night-duration">Minutes you have</Label><Input id="night-duration" required type="number" min={15} max={1440} className="h-11" value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))} /></div>
    <fieldset className="sm:col-span-2"><legend className="mb-1.5 text-sm font-medium">Invite</legend><div className="flex flex-wrap gap-2">{members.map((member) => {
      const chosen = invited.includes(member.userId);
      return <button key={member.userId} type="button" aria-pressed={chosen} onClick={() => setInvited(chosen ? invited.filter((id) => id !== member.userId) : [...invited, member.userId])} className={cn("flex h-11 items-center gap-2 rounded-md border border-input bg-card pl-2 pr-3.5 font-medium hover:border-primary", chosen && "border-primary bg-secondary shadow-[inset_0_0_0_1px_hsl(var(--primary))]")}><Meeple id={member.userId} className="h-6 w-6" />{member.displayName}</button>;
    })}</div></fieldset>
    <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="night-notes">Notes</Label><Textarea id="night-notes" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
    <Button type="submit" className="sm:col-span-2" disabled={pending || !title.trim() || !startsAt}>{submitLabel}</Button>
  </form>;
}
