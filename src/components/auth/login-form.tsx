"use client";

import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithRedirect,
  updateProfile,
} from "firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

async function establishSession(idToken: string) {
  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!response.ok) throw new Error("Unable to establish a secure session.");
}

async function finishSession(idToken: string) {
  await establishSession(idToken);
  const next = new URLSearchParams(window.location.search).get("next");
  const destination = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  window.location.assign(destination);
}

export function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    getRedirectResult(getClientAuth())
      .then(async (credential) => {
        if (active && credential) await finishSession(await credential.user.getIdToken(true));
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to finish Google sign-in.");
      });
    return () => { active = false; };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setStatus("");
    try {
      const auth = getClientAuth();
      const credential = mode === "signup"
        ? await createUserWithEmailAndPassword(auth, email, password)
        : await signInWithEmailAndPassword(auth, email, password);
      if (mode === "signup") {
        await updateProfile(credential.user, { displayName: displayName.trim() });
      }
      await finishSession(await credential.user.getIdToken(true));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in.");
    } finally {
      setPending(false);
    }
  };

  const google = async () => {
    setPending(true);
    setError("");
    try {
      await signInWithRedirect(getClientAuth(), new GoogleAuthProvider());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in with Google.");
      setPending(false);
    }
  };

  const resetPassword = async () => {
    setError("");
    setStatus("");
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setPending(true);
    try {
      await sendPasswordResetEmail(getClientAuth(), email.trim());
      setStatus("If that email belongs to an account, Firebase has sent a password reset link.");
    } catch {
      // Keep the response generic so this form cannot be used to enumerate accounts.
      setStatus("If that email belongs to an account, Firebase has sent a password reset link.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-0 bg-transparent shadow-none">
      <CardHeader>
        <CardTitle>{mode === "signin" ? "Welcome back" : "Create your account"}</CardTitle>
        <CardDescription>Your account follows you across every household you join.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form className="space-y-4" onSubmit={submit}>
          {mode === "signup" && (
            <div className="space-y-2">
              <Label htmlFor="displayName">Display name</Label>
              <Input id="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={80} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={mode === "signup" ? 12 : 1} maxLength={128} pattern={mode === "signup" ? "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,128}" : undefined} title={mode === "signup" ? "Use 12 or more characters with upper case, lower case, and a number." : undefined} required />
            {mode === "signup" && <p className="text-xs text-muted-foreground">Use 12 or more characters with upper case, lower case, and a number.</p>}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
          <Button className="w-full" type="submit" disabled={pending}>
            {pending ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        {mode === "signin" && <Button className="w-full" type="button" variant="link" onClick={resetPassword} disabled={pending}>Forgot your password?</Button>}
        <Button className="w-full" variant="outline" onClick={google} disabled={pending}>Continue with Google</Button>
        <Button className="w-full" variant="link" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
        </Button>
      </CardContent>
    </Card>
  );
}
