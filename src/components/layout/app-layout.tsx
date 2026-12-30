"use client";

import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";
import { MobileNav, SideRail } from "@/components/layout/navigation";

export function AppLayout({ children }: PropsWithChildren) {
  const pathname = usePathname();
  if (pathname.startsWith("/login")) return children;

  return (
    <div className="md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <SideRail />
      <div id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl pb-28 outline-none md:pb-10">{children}</div>
      <MobileNav />
    </div>
  );
}
