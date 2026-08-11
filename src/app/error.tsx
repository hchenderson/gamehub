"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("GameHub page error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6 text-center">
      <div className="space-y-4">
        <h2 className="text-2xl font-bold">Something went wrong</h2>
        <p className="text-muted-foreground">The error was recorded. You can safely try this page again.</p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
