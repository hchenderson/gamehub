"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GoogleAuthProvider, linkWithRedirect, sendPasswordResetEmail, unlink } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccountAction, updateProfileAction, type AccountData } from "@/services/account-service";
import { getClientAuth } from "@/lib/firebase/client";

export function AccountManager({ account }: { account: AccountData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [displayName, setDisplayName] = useState(account.displayName);
  const [photoURL, setPhotoURL] = useState(account.photoURL);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const run = (operation: () => Promise<unknown>) => startTransition(async () => { setError(""); try { await operation(); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : "The account update failed."); } });
  const currentFirebaseUser = () => {
    const user = getClientAuth().currentUser;
    if (!user) throw new Error("Refresh your sign-in before changing connected providers.");
    return user;
  };
  return <div className="grid gap-6 lg:grid-cols-2">
    <Card><CardHeader><CardTitle>Profile</CardTitle><CardDescription>Your account identity follows you across households. Household-specific nicknames remain separate.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="space-y-2"><Label htmlFor="accountName">Display name</Label><Input id="accountName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="accountPhoto">Photo URL</Label><Input id="accountPhoto" type="url" value={photoURL} onChange={(event) => setPhotoURL(event.target.value)} /></div><Button disabled={pending || !displayName.trim()} onClick={() => run(() => updateProfileAction({ displayName, photoURL }))}>Save profile</Button></CardContent></Card>
    <Card><CardHeader><CardTitle>Sign-in methods</CardTitle><CardDescription>Keep at least one provider connected so you cannot lock yourself out.</CardDescription></CardHeader><CardContent className="space-y-3"><p className="text-sm">Connected: {account.providers.length ? account.providers.join(", ") : "Pending provider link"}</p>{!account.providers.includes("google.com") && <Button variant="outline" onClick={() => run(() => linkWithRedirect(currentFirebaseUser(), new GoogleAuthProvider()))}>Connect Google</Button>}{account.providers.includes("password") && <Button variant="outline" onClick={() => run(() => sendPasswordResetEmail(getClientAuth(), account.email))}>Send password reset</Button>}{account.providers.length > 1 && account.providers.map((provider) => <Button key={provider} variant="outline" disabled={pending} onClick={() => run(() => unlink(currentFirebaseUser(), provider))}>Disconnect {provider}</Button>)}</CardContent></Card>
    <Card><CardHeader><CardTitle>Export your data</CardTitle><CardDescription>Download account, household memberships, linked player records, plays, game nights, tournaments, and notifications as JSON.</CardDescription></CardHeader><CardContent><Button asChild><a href="/api/account/export">Download export</a></Button></CardContent></Card>
    <Card className="border-destructive/40"><CardHeader><CardTitle className="text-destructive">Delete account</CardTitle><CardDescription>Transfer or archive owned households first. Your login and membership access are removed; household play history is preserved with your player identity unlinked.</CardDescription></CardHeader><CardContent className="space-y-3"><Label htmlFor="deleteAccount">Enter DELETE</Label><Input id="deleteAccount" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /><Button variant="destructive" disabled={pending || confirmation !== "DELETE"} onClick={() => { if (window.confirm("Permanently delete this account? Download an export first if needed.")) run(() => deleteAccountAction(confirmation)); }}>Delete account permanently</Button></CardContent></Card>
    {error && <p role="alert" className="text-sm text-destructive lg:col-span-2">{error}</p>}
  </div>;
}
