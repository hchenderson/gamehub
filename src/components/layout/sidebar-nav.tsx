
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, Gamepad2, Home, LayoutDashboard, Lightbulb, MessageSquare, PlusSquare, Settings, Users, Swords } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import {
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppLogo } from "@/components/icons";
import { HouseholdSwitcher } from "@/components/households/household-switcher";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "My Games", icon: Gamepad2 },
  { href: "/log-play", label: "Log a Play", icon: PlusSquare },
  { href: "/players", label: "Players", icon: Users },
  { href: "/game-nights", label: "Game Nights", icon: CalendarDays },
  { href: "/tournaments", label: "Tournaments", icon: Swords },
  { href: "/suggestions", label: "Suggestions", icon: Lightbulb },
];

const secondaryLinks = [
    { href: "/households", label: "Households", icon: Home },
    { href: "/feedback", label: "Feedback", icon: MessageSquare },
    { href: "/activity", label: "Activity", icon: Bell },
    { href: "/account", label: "Account", icon: Settings },
];

export function SidebarNav() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  const handleLinkClick = () => {
    setOpenMobile(false);
  };

  return (
    <div className="flex h-full flex-col">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 p-3">
            <AppLogo className="h-8 w-8" />
            <span className="text-xl font-headline font-semibold text-sidebar-foreground transition-opacity duration-200 group-data-[state=collapsed]:opacity-0">BoardGame Hub</span>
        </div>
      </SidebarHeader>
      <SidebarContent className="flex-1">
        <HouseholdSwitcher />
        <SidebarMenu>
          {links.map((link) => (
            <SidebarMenuItem key={link.href}>
              <SidebarMenuButton
                asChild
                isActive={pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href))}
                tooltip={{children: link.label, side: "right", align: "center"}}
                onClick={handleLinkClick}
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
            {secondaryLinks.map((link) => (
                <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname === link.href}
                        tooltip={{children: link.label, side: "right", align: "center"}}
                        onClick={handleLinkClick}
                    >
                        <Link href={link.href}>
                            <link.icon className="shrink-0" />
                            <span className="truncate">{link.label}</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            ))}
         </SidebarMenu>
         <SignOutButton />
      </SidebarFooter>
    </div>
  );
}
