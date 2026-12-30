import { Header } from "@/components/header";
import { SuggestionPicker } from "@/components/suggestions/suggestion-picker";
import { getSuggestionData } from "@/services/suggestion-service";

export const dynamic = "force-dynamic";

export default async function SuggestionsPage() {
  return <div className="flex w-full flex-col"><Header title="What to play" /><main className="px-4 py-4 md:px-8 md:py-6"><SuggestionPicker {...await getSuggestionData()} /></main></div>;
}
