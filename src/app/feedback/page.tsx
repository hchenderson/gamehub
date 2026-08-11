

import { Header } from '@/components/header';
import { FeedbackForm } from '@/components/feedback/feedback-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getFeedback } from '@/services/feedback-service';
import { formatDistanceToNow } from 'date-fns';

export const revalidate = 0;

async function PastFeedback() {
    const feedbackItems = await getFeedback();

    return (
        <Card className="mt-8">
            <CardHeader>
                <CardTitle>Your Previous Feedback</CardTitle>
                <CardDescription>Only feedback submitted by your account is shown here.</CardDescription>
            </CardHeader>
            <CardContent>
                {feedbackItems.length > 0 ? (
                    <div className="space-y-4">
                        {feedbackItems.map((item) => (
                            <div key={item.id} className="flex items-start gap-4 rounded-lg border p-4">
                                <div className="flex-1">
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.category} · {item.status}</p>
                                    <p className="mt-1 text-sm">{item.message}</p>
                                    <p className="text-xs text-muted-foreground mt-2">
                                        {formatDistanceToNow(new Date(item.submittedAt), { addSuffix: true })}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center text-muted-foreground py-8">
                        <p>No feedback has been submitted yet.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}


export default function FeedbackPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header title="Submit Feedback" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
        <FeedbackForm />
        <PastFeedback />
      </main>
    </div>
  );
}
