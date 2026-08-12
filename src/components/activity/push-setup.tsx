"use client";

import { useState, useTransition } from "react";
import { getMessaging, getToken, isSupported } from "firebase/messaging";
import { Button } from "@/components/ui/button";
import { getClientApp } from "@/lib/firebase/client";
import { registerPushTokenAction } from "@/services/notification-service";

export function PushSetup() {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) return <p className="text-xs text-muted-foreground">Push delivery becomes available when the Firebase Web Push certificate is configured.</p>;
  const enable = () => startTransition(async () => {
    setMessage("");
    try {
      if (!(await isSupported())) throw new Error("Push notifications are not supported in this browser.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
      const token = await getToken(getMessaging(getClientApp()), { vapidKey, serviceWorkerRegistration: registration });
      if (!token) throw new Error("Firebase did not return a push token.");
      await registerPushTokenAction(token);
      setMessage("Push notifications are enabled on this device.");
    } catch (caught) { setMessage(caught instanceof Error ? caught.message : "Push setup failed."); }
  });
  return <div className="space-y-2"><Button type="button" size="sm" variant="outline" disabled={pending} onClick={enable}>Enable push on this device</Button>{message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}</div>;
}
