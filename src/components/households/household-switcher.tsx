"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Home } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  getHouseholdNavigation,
  setActiveHouseholdAction,
  type HouseholdSummary,
} from "@/services/household-service";

export function HouseholdSwitcher() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [households, setHouseholds] = useState<HouseholdSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getHouseholdNavigation().then((result) => {
      if (!active) return;
      setHouseholds(result.households);
      setActiveId(result.activeId);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  if (!households.length) return null;

  return (
    <div className="px-1">
      <div className="mb-1 flex items-center gap-2 text-xs font-medium text-rail-foreground"><Home className="h-3.5 w-3.5" />Active household</div>
      <Select
        value={activeId ?? undefined}
        disabled={pending}
        onValueChange={(householdId) => {
          setActiveId(householdId);
          startTransition(async () => {
            await setActiveHouseholdAction(householdId);
            router.refresh();
          });
        }}
      >
        <SelectTrigger className="h-9 border-white/15 bg-rail-accent text-white"><SelectValue placeholder="Choose household" /></SelectTrigger>
        <SelectContent>{households.map((household) => <SelectItem key={household.id} value={household.id}>{household.name}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}
