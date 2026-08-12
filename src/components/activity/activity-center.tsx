"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { markAllNotificationsReadAction, markNotificationReadAction, updateNotificationPreferencesAction, type ActivityItem, type NotificationItem } from "@/services/notification-service";
import type { NotificationPreferences } from "@/schemas/domain";
import { PushSetup } from "@/components/activity/push-setup";

export function ActivityCenter({ activity, notifications, preferences: initialPreferences, channelAvailability }: { activity: ActivityItem[]; notifications: NotificationItem[]; preferences: NotificationPreferences; channelAvailability: { email: boolean; push: boolean } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preferences, setPreferences] = useState(initialPreferences);
  const update = (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    startTransition(async () => { await updateNotificationPreferencesAction(next); router.refresh(); });
  };
  return <div className="grid gap-6 xl:grid-cols-3">
    <Card><CardHeader><CardTitle>Preferences</CardTitle><CardDescription>Unavailable delivery channels stay disabled until their production integration is configured.</CardDescription></CardHeader><CardContent className="space-y-3">{(["inApp", "email", "push", "invitations", "gameNights"] as const).map((key) => { const unavailable = (key === "email" || key === "push") && !channelAvailability[key]; return <div key={key} className="flex items-center justify-between gap-3"><Label htmlFor={`preference-${key}`} className="capitalize">{key.replace(/([A-Z])/g, " $1")}{unavailable ? " (not configured)" : ""}</Label><Switch id={`preference-${key}`} checked={preferences[key]} onCheckedChange={(value) => update(key, value)} disabled={pending || unavailable} /></div>; })}<PushSetup /></CardContent></Card>
    <Card><CardHeader><div className="flex items-center justify-between gap-3"><div><CardTitle>Notifications</CardTitle><CardDescription>{notifications.filter((item) => !item.readAt).length} unread</CardDescription></div><Button size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => { await markAllNotificationsReadAction(); router.refresh(); })}>Mark all read</Button></div></CardHeader><CardContent className="space-y-3">{notifications.length ? notifications.map((item) => <Link href={item.href} key={item.id} className={`block rounded-md border p-3 ${item.readAt ? "opacity-70" : "bg-primary/5"}`} onClick={() => { if (!item.readAt) startTransition(() => markNotificationReadAction(item.id)); }}><p className="font-medium">{item.title}</p><p className="text-sm">{item.body}</p><p className="mt-1 text-xs text-muted-foreground">{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}</p></Link>) : <p className="text-sm text-muted-foreground">No notifications yet.</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle>Household activity</CardTitle><CardDescription>Administrative and product changes are retained as an audit history.</CardDescription></CardHeader><CardContent className="space-y-3">{activity.length ? activity.map((item) => <div key={item.id} className="border-b pb-3 last:border-0"><p className="text-sm"><strong>{item.actorName}</strong> {item.summary}</p><p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}</p></div>) : <p className="text-sm text-muted-foreground">No recorded activity yet.</p>}</CardContent></Card>
  </div>;
}
