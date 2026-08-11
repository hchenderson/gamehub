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
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Households" />
      <main className="p-4 md:p-6"><HouseholdManager households={households} active={active} /></main>
    </div>
  );
}
