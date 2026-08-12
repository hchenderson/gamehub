import { Header } from "@/components/header";
import { AccountManager } from "@/components/account/account-manager";
import { getAccountData } from "@/services/account-service";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const account = await getAccountData();
  return <div className="flex min-h-screen w-full flex-col"><Header title="Account & Privacy" /><main className="p-4 md:p-6"><AccountManager account={account} /></main></div>;
}
