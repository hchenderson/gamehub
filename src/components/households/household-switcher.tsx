"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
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

  // The menu stays mounted while pages change, so load the list again after a visit to the
  // Household page (creating, joining, renaming or leaving one) and whenever the menu opens.
  const onHouseholdPage = usePathname().startsWith("/households");
  const load = useCallback(() => getHouseholdNavigation().then((result) => {
    setHouseholds(result.households);
    setActiveId(result.activeId);
  }).catch(() => undefined), []);
  useEffect(() => { void load(); }, [load, onHouseholdPage]);

  if (!households.length) return null;

  return (
    <div className="px-1">
      <div className="mb-1 flex items-center gap-2 text-xs font-medium text-rail-foreground"><Home className="h-3.5 w-3.5" />Active household</div>
      <Select
        value={activeId ?? undefined}
        disabled={pending}
        onOpenChange={(open) => { if (open) void load(); }}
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
