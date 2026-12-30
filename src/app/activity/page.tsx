import { Header } from "@/components/header";
import { ActivityCenter } from "@/components/activity/activity-center";
import { getActivityCenterData } from "@/services/notification-service";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const data = await getActivityCenterData();
  return <div className="flex w-full flex-col"><Header title="Activity & Notifications" /><main className="p-4 md:px-8 md:py-6"><ActivityCenter {...data} /></main></div>;
}
