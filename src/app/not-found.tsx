import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="flex min-h-screen items-center justify-center p-6"><div className="text-center"><h1 className="text-3xl font-bold">That page isn’t in this game box</h1><p className="mt-2 text-muted-foreground">It may have moved, been archived, or belong to another household.</p><Button className="mt-4" asChild><Link href="/">Return to dashboard</Link></Button></div></main>;
}
