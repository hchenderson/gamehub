import { Header } from '@/components/layout/header';

export default function SuggestionsPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Suggestions" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <div className="flex items-center">
          <h1 className="text-lg font-semibold md:text-2xl">AI Suggestions</h1>
        </div>
        <div className="flex-1">
            <p>AI-powered suggestions will appear here.</p>
        </div>
      </main>
    </div>
  );
}
