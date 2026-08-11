"use client";

import { signOut } from "firebase/auth";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getClientAuth } from "@/lib/firebase/client";
import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      className="w-full justify-start"
      onClick={async () => {
        await fetch("/api/auth/session", { method: "DELETE" });
        await signOut(getClientAuth()).catch(() => undefined);
        router.replace("/login");
        router.refresh();
      }}
    >
      <LogOut className="mr-2 h-4 w-4" /> Sign out
    </Button>
  );
}
