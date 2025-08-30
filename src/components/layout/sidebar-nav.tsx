
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gamepad2, LayoutDashboard, Lightbulb, LogOut, PlusSquare, UserCircle, Users } from "lucide-react";
import {
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppLogo } from "@/components/icons";
import { useSidebar } from "@/components/ui/sidebar";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "My Games", icon: Gamepad2 },
  { href: "/log-play", label: "Log a Play", icon: PlusSquare },
  { href: "/players", label: "Players", icon: Users },
  { href: "/suggestions", label: "Suggestions", icon: Lightbulb },
];

export function SidebarNav() {
  const pathname = usePathname();
  const { state } = useSidebar();

  return (
    <div className="flex h-full flex-col">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 p-3">
            <AppLogo className="h-8 w-8 text-primary" />
            <span className="text-xl font-headline font-semibold text-sidebar-foreground transition-opacity duration-200 group-data-[state=collapsed]:opacity-0">BoardGame Hub</span>
        </div>
      </SidebarHeader>
      <SidebarContent className="flex-1">
        <SidebarMenu>
          {links.map((link) => (
            <SidebarMenuItem key={link.href}>
              <SidebarMenuButton
                asChild
                isActive={pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href))}
                tooltip={{children: link.label, side: "right", align: "center"}}
              >
                <Link href={link.href}>
                  <link.icon className="shrink-0" />
                  <span className="truncate">{link.label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>
      <Separator className="bg-sidebar-border" />
      <SidebarFooter>
         <SidebarMenu>
            <SidebarMenuItem>
                <SidebarMenuButton tooltip={{children: "Profile", side: "right", align: "center"}}>
                    <UserCircle className="shrink-0" />
                    <span className="truncate">Your Name</span>
                </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
                <SidebarMenuButton tooltip={{children: "Log Out", side: "right", align: "center"}}>
                    <LogOut className="shrink-0" />
                    <span className="truncate">Log Out</span>
                </SidebarMenuButton>
            </SidebarMenuItem>
         </SidebarMenu>
      </SidebarFooter>
    </div>
  );
}
