import { cookies } from "next/headers";
import { Header } from "@/components/header";
import { HouseholdManager } from "@/components/households/household-manager";
import { ACTIVE_HOUSEHOLD_COOKIE, requireUser } from "@/server/auth";
import { getActiveHouseholdDetails, listHouseholds } from "@/services/household-service";

export const dynamic = "force-dynamic";

export default async function HouseholdsPage() {
  await requireUser();
  const households = await listHouseholds();
  const activeId = (await cookies()).get(ACTIVE_HOUSEHOLD_COOKIE)?.value ?? households[0]?.id;
  const active = activeId ? await getActiveHouseholdDetails().catch(() => null) : null;

  return (
    <div className="flex w-full flex-col">
      <Header title={active?.name ?? "Household"} />
      <main className="px-4 py-4 md:px-8 md:py-6"><HouseholdManager households={households} active={active} /></main>
    </div>
  );
}
