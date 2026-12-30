import { GameNightHub } from "@/components/game-nights/game-night-hub";
import { getGameNightHubData } from "@/services/game-night-service";

export const dynamic = "force-dynamic";

export default async function GameNightsPage() {
  return <div className="flex w-full flex-col"><GameNightHub {...await getGameNightHubData()} /></div>;
}
