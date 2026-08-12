import { Header } from "@/components/header";
import { GameNightHub } from "@/components/game-nights/game-night-hub";
import { getGameNightHubData } from "@/services/game-night-service";

export const dynamic = "force-dynamic";

export default async function GameNightsPage() {
  const data = await getGameNightHubData();
  return <div className="flex min-h-screen w-full flex-col"><Header title="Game Nights" /><main className="p-4 md:p-6"><GameNightHub {...data} /></main></div>;
}
