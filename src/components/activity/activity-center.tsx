"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { markAllNotificationsReadAction, markNotificationReadAction, updateNotificationPreferencesAction, type ActivityItem, type NotificationItem } from "@/services/notification-service";
import type { NotificationPreferences } from "@/schemas/domain";
import { PushSetup } from "@/components/activity/push-setup";

const PREFERENCES: Array<[keyof NotificationPreferences, string]> = [["inApp", "Show them here"], ["email", "Email"], ["push", "On this device"], ["invitations", "Household invitations"], ["gameNights", "Game nights"]];

export function ActivityCenter({ activity, notifications, preferences: initialPreferences, channelAvailability }: { activity: ActivityItem[]; notifications: NotificationItem[]; preferences: NotificationPreferences; channelAvailability: { email: boolean; push: boolean } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preferences, setPreferences] = useState(initialPreferences);
  const update = (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    startTransition(async () => { try { await updateNotificationPreferencesAction(next); router.refresh(); } catch { setPreferences(preferences); } });
  };
  const unread = notifications.filter((item) => !item.readAt).length;
  const ago = (iso: string) => <span suppressHydrationWarning>{formatDistanceToNow(new Date(iso), { addSuffix: true })}</span>;
  return <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-[1.4fr_1fr]">
    <div className="space-y-10">
      <section aria-labelledby="notifications"><div className="flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 id="notifications" className="text-xl font-bold">For you{unread > 0 && <span className="ml-2 rounded-md bg-gold px-2 py-0.5 text-base text-gold-foreground">{unread} new</span>}</h2>{unread > 0 && <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => { await markAllNotificationsReadAction(); router.refresh(); })}>Mark all read</Button>}</div>
        {notifications.length ? <ul className="mt-2 divide-y rounded-xl bg-card">{notifications.map((item) => <li key={item.id}><Link href={item.href} className="flex gap-3 px-5 py-4 hover:bg-muted/60" onClick={() => { if (!item.readAt) startTransition(() => markNotificationReadAction(item.id)); }}><span aria-hidden className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-[3px] ${item.readAt ? "bg-border" : "bg-gold"}`} /><span><span className={item.readAt ? "block" : "block font-semibold"}>{item.title}{!item.readAt && <span className="sr-only"> (new)</span>}</span><span className="block text-sm">{item.body}</span><span className="block text-sm text-muted-foreground">{ago(item.createdAt)}</span></span></Link></li>)}</ul> : <p className="mt-1 text-muted-foreground">Invitations and game night news will show up here.</p>}
      </section>
      <section aria-labelledby="household-activity"><h2 id="household-activity" className="text-xl font-bold">In the household</h2>
        {activity.length ? <ol className="mt-1 divide-y">{activity.map((item) => <li key={item.id} className="py-3"><p><strong>{item.actorName}</strong> {item.summary}</p><p className="text-sm text-muted-foreground">{ago(item.createdAt)}</p></li>)}</ol> : <p className="mt-1 text-muted-foreground">Changes to games, plays and members are listed here.</p>}
      </section>
    </div>
    <Panel title="What to tell you about" className="self-start"><ul className="divide-y">{PREFERENCES.map(([key, label]) => { const unavailable = (key === "email" || key === "push") && !channelAvailability[key]; return <li key={key} className="flex min-h-12 items-center justify-between gap-3"><Label htmlFor={`preference-${key}`} className="text-base">{label}{unavailable && <span className="font-normal text-muted-foreground"> (not set up)</span>}</Label><Switch id={`preference-${key}`} checked={preferences[key]} onCheckedChange={(value) => update(key, value)} disabled={pending || unavailable} /></li>; })}</ul><div className="mt-4"><PushSetup /></div></Panel>
  </div>;
}
