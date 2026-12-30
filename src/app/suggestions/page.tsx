

import { Header } from '@/components/header';
import { SuggestionForm } from '@/components/suggestions/suggestion-form';

export default function SuggestionsPage() {
  return (
    <div className="flex w-full flex-col">
      <Header title="What to play" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:px-8 md:py-6">
        <SuggestionForm />
      </main>
    </div>
  );
}
