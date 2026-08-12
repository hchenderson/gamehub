"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body><main className="flex min-h-screen items-center justify-center p-6"><div className="max-w-md rounded-lg border p-6 text-center"><h1 className="text-2xl font-bold">GameHub hit an unexpected error</h1><p className="mt-2 text-sm text-muted-foreground">Your data is safe. Try the request again; if it continues, include reference {error.digest ?? "unavailable"} with feedback.</p><button className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={reset}>Try again</button></div></main></body></html>;
}
