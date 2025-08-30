
import { Header } from '@/components/layout/header';
import { SuggestionForm } from '@/components/suggestions/suggestion-form';

export default function SuggestionsPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Game Suggestions" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <SuggestionForm />
      </main>
    </div>
  );
}
