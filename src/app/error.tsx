"use client";

import { useEffect } from "react";
import { GameBox } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("GameHub page error", { message: error.message, digest: error.digest });
  }, [error]);

  return <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col justify-center gap-8 p-6 sm:flex-row sm:items-center"><GameBox game={{ name: "Bad roll", boxColor: "Red" }} className="w-36 shrink-0 rotate-3" /><div><h1 className="text-4xl font-extrabold tracking-[-0.03em]">This page didn&apos;t load</h1><p className="mt-3 text-lg text-muted-foreground">Nothing you saved is lost. Try again, and if it keeps happening, send feedback from the menu.</p><Button className="mt-5" onClick={reset}>Try again</Button></div></main>;
}
