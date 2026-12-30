"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, ClipboardPenLine, Home, House, Lightbulb, Library, Menu, MessageSquare, Plus, Swords, UserRound, Users, type LucideIcon } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { HouseholdSwitcher } from "@/components/households/household-switcher";
import { AppLogo } from "@/components/icons";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface NavigationLink { href: string; label: string; icon: LucideIcon }

const main: NavigationLink[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/games", label: "Games", icon: Library },
  { href: "/players", label: "Players", icon: Users },
  { href: "/score", label: "Keep score", icon: ClipboardPenLine },
  { href: "/game-nights", label: "Game nights", icon: CalendarDays },
  { href: "/tournaments", label: "Tournaments", icon: Swords },
  { href: "/suggestions", label: "What to play", icon: Lightbulb },
];
const secondary: NavigationLink[] = [
  { href: "/activity", label: "Activity", icon: Bell },
  { href: "/households", label: "Household", icon: House },
  { href: "/account", label: "Account", icon: UserRound },
  { href: "/feedback", label: "Feedback", icon: MessageSquare },
];

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

function RailLinks({ links, onNavigate }: { links: NavigationLink[]; onNavigate?: () => void }) {
  const isActive = useIsActive();
  return <ul className="space-y-0.5">{links.map(({ href, label, icon: Icon }) => <li key={href}>
    <Link href={href} onClick={onNavigate} aria-current={isActive(href) ? "page" : undefined}
      className={cn("flex h-11 items-center gap-3 rounded-md px-3 font-medium text-rail-foreground transition-colors hover:bg-rail-accent hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold", isActive(href) && "bg-rail-accent text-white")}>
      <Icon aria-hidden className={cn("h-5 w-5", isActive(href) && "text-gold")} />{label}
    </Link>
  </li>)}</ul>;
}

export function SideRail() {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto bg-rail px-3 py-5 text-rail-foreground md:flex">
      <Link href="/" className="flex items-center gap-2.5 px-2 font-headline text-lg font-extrabold tracking-[-0.02em] text-white"><AppLogo className="h-8 w-8" />BoardGame Hub</Link>
      <Link href="/log-play" className="flex h-12 items-center justify-center gap-2 rounded-md bg-gold font-semibold text-gold-foreground transition-colors hover:bg-gold/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"><Plus aria-hidden className="h-5 w-5" />Log a play</Link>
      <nav aria-label="Main" className="flex flex-1 flex-col justify-between gap-6"><RailLinks links={main} /><RailLinks links={secondary} /></nav>
      <div className="space-y-2 border-t border-white/10 pt-4"><HouseholdSwitcher /><SignOutButton /></div>
    </aside>
  );
}

export function MobileNav() {
  const isActive = useIsActive();
  const [open, setOpen] = useState(false);
  const tab = "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-rail-foreground";
  const tabs = main.slice(0, 3);
  const link = ({ href, label, icon: Icon }: NavigationLink) => <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} className={cn(tab, isActive(href) && "text-white")}><Icon aria-hidden className={cn("h-6 w-6", isActive(href) && "text-gold")} />{label}</Link>;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex items-center bg-rail pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.slice(0, 2).map(link)}
      <Link href="/log-play" aria-label="Log a play" className="mx-1 flex h-12 w-14 items-center justify-center rounded-md bg-gold text-gold-foreground"><Plus aria-hidden className="h-7 w-7" /></Link>
      {tabs.slice(2).map(link)}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className={tab}><Menu aria-hidden className="h-6 w-6" />More</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-xl border-0 bg-rail text-rail-foreground">
          <SheetHeader className="sr-only"><SheetTitle>More</SheetTitle><SheetDescription>Other pages, household and sign out</SheetDescription></SheetHeader>
          <RailLinks links={[...main.slice(3), ...secondary]} onNavigate={() => setOpen(false)} />
          <div className="mt-4 space-y-2 border-t border-white/10 pt-4"><HouseholdSwitcher /><SignOutButton /></div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
