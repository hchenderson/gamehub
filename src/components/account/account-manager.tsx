"use client";

import { errorText } from "@/lib/utils";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GoogleAuthProvider, linkWithRedirect, sendPasswordResetEmail, unlink } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Panel } from "@/components/ui/panel";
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
  const [resetSent, setResetSent] = useState(false);
  const run = (operation: () => Promise<unknown>) => startTransition(async () => { setError(""); try { await operation(); router.refresh(); } catch (caught) { setError(errorText(caught, "The account update failed.")); } });
  const currentFirebaseUser = () => {
    const user = getClientAuth().currentUser;
    if (!user) throw new Error("Refresh your sign-in before changing connected providers.");
    return user;
  };
  const providerName = (provider: string) => ({ "google.com": "Google", password: "Email and password" })[provider] ?? provider;
  return <div className="max-w-3xl space-y-6">
    {error && <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{error}</p>}
    <Panel title="Profile" description="Your name in every household you belong to."><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); run(() => updateProfileAction({ displayName, photoURL })); }}><div className="space-y-1.5"><Label htmlFor="accountName">Name</Label><Input id="accountName" className="h-11" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="accountPhoto">Photo link</Label><Input id="accountPhoto" type="url" className="h-11" value={photoURL} onChange={(event) => setPhotoURL(event.target.value)} /></div><Button type="submit" className="sm:w-fit" disabled={pending || !displayName.trim()}>Save profile</Button></form></Panel>
    <Panel title="Signing in" description={account.email}>
      <ul className="divide-y">{account.providers.map((provider) => <li key={provider} className="flex min-h-14 items-center justify-between gap-4 py-2"><span className="font-medium">{providerName(provider)}</span>{account.providers.length > 1 && <Button variant="ghost" disabled={pending} onClick={() => run(() => unlink(currentFirebaseUser(), provider))}>Disconnect</Button>}</li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2">{!account.providers.includes("google.com") && <Button variant="outline" onClick={() => run(() => linkWithRedirect(currentFirebaseUser(), new GoogleAuthProvider()))}>Connect Google</Button>}{account.providers.includes("password") && <Button variant="outline" disabled={pending} onClick={() => run(async () => { await sendPasswordResetEmail(getClientAuth(), account.email); setResetSent(true); })}>{resetSent ? "Reset email sent" : "Reset password by email"}</Button>}</div>
    </Panel>
    <Panel title="Your data" description="A JSON file with your account, households, players, plays, game nights, tournaments and notifications."><Button asChild variant="outline"><a href="/api/account/export">Download export</a></Button></Panel>
    <Panel tone="danger" title="Delete account" description="Hand over or archive any household you own first. Your sign-in is removed. Past plays stay in the household's history, no longer linked to you."><Label htmlFor="deleteAccount">Type DELETE to confirm</Label><div className="mt-1.5 flex flex-wrap gap-2"><Input id="deleteAccount" className="h-11 max-w-48" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /><ConfirmButton variant="destructive" disabled={pending || confirmation !== "DELETE"} title="Delete your account for good?" description="This can't be undone. Download your data first if you want a copy." action="Delete account" onConfirm={() => run(() => deleteAccountAction(confirmation))}>Delete account</ConfirmButton></div></Panel>
  </div>;
}
