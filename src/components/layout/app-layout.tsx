
"use client";

import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";
import { Sidebar, SidebarInset } from "@/components/ui/sidebar";
import { SidebarNav } from "@/components/layout/sidebar-nav";

export function AppLayout({ children }: PropsWithChildren) {
  const pathname = usePathname();
  if (pathname.startsWith("/login")) return children;

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarNav />
      </Sidebar>
      <SidebarInset>
        {children}
      </SidebarInset>
    </>
  );
}
