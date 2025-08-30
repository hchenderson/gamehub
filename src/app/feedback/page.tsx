
import { Header } from '@/components/layout/header';
import { FeedbackForm } from '@/components/feedback/feedback-form';

export default function FeedbackPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Submit Feedback" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <FeedbackForm />
      </main>
    </div>
  );
}
