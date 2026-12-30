import Link from "next/link";
import { GameBox } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col justify-center gap-8 p-6 sm:flex-row sm:items-center"><GameBox game={{ name: "Missing piece", boxColor: "Dark green" }} className="w-36 shrink-0 -rotate-3" /><div><h1 className="text-4xl font-extrabold tracking-[-0.03em]">This isn&apos;t in the box</h1><p className="mt-3 text-lg text-muted-foreground">The page may have moved, been removed, or belong to another household.</p><Button className="mt-5" asChild><Link href="/">Go to the dashboard</Link></Button></div></main>;
}
