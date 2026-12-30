import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { Shelf } from "@/components/dashboard/shelf";
import { AppLogo } from "@/components/icons";
import { getCurrentUser } from "@/server/auth";

// Decoration only: invented titles, never anyone's collection.
const DISPLAY = [["Harbor Lights", "teal", 90, 5], ["Nine Foxes", "orange", 40, 2], ["Tin Rail", "dark blue", 150, 8], ["Moss", "green", 30, 1], ["Regent's Gambit", "maroon", 120, 4], ["Pocket Orchard", "yellow", 20, 3], ["Deep Signal", "black", 180, 6], ["Papermill", "tan", 60, 2], ["Lanternfish", "purple", 75, 4], ["Quarry", "gray", 100, 1]] as const;

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-rows-1 lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col justify-between gap-10 overflow-hidden bg-rail px-6 pb-8 pt-8 text-white sm:pb-0 md:px-12 md:pt-12">
        <p className="flex items-center gap-2.5 font-headline text-xl font-extrabold tracking-[-0.02em]"><AppLogo className="h-9 w-9" />BoardGame Hub</p>
        <h1 className="max-w-[14ch] text-4xl font-extrabold leading-[1.02] tracking-[-0.035em] md:text-6xl">Settle who really wins at your table.</h1>
        <div aria-hidden inert className="hidden sm:block"><Shelf games={DISPLAY.map(([name, boxColor, maxTime, plays]) => ({ id: name, name, boxColor, maxTime, plays }))} /></div>
      </div>
      <div className="flex items-center justify-center p-6 md:p-10"><Suspense><LoginForm /></Suspense></div>
    </main>
  );
}
