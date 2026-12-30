"use client";

import "./globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body className="bg-background text-foreground"><main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center p-6"><h1 className="text-4xl font-extrabold tracking-[-0.03em]">BoardGame Hub didn&apos;t open</h1><p className="mt-3 text-lg text-muted-foreground">Nothing you saved is lost. Try again in a moment.</p><div className="mt-5"><button className="min-h-11 rounded-md bg-primary px-5 font-medium text-primary-foreground" onClick={reset}>Try again</button></div>{error.digest && <p className="mt-6 text-sm text-muted-foreground">Reference {error.digest}</p>}</main></body></html>;
}
