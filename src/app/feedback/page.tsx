import { FeedbackForm } from "@/components/feedback/feedback-form";
import { Header } from "@/components/header";
import { PlayDate } from "@/components/play-date";
import { getFeedback } from "@/services/feedback-service";

export const revalidate = 0;

const CATEGORY = { bug: "Bug", idea: "Idea", other: "Other" };
const STATUS = { new: "Sent", reviewed: "Read", closed: "Closed" };

export default async function FeedbackPage() {
  const items = await getFeedback();
  return <div className="flex w-full flex-col">
    <Header title="Feedback" />
    <main className="grid grid-cols-1 gap-x-10 gap-y-10 px-4 py-4 md:px-8 md:py-6 lg:grid-cols-2">
      <FeedbackForm />
      <section aria-labelledby="sent"><h2 id="sent" className="text-xl font-bold">What you've sent</h2>
        {items.length ? <ul className="mt-1 divide-y">{items.map((item) => <li key={item.id} className="py-3"><p className="whitespace-pre-line">{item.message}</p><p className="mt-1 text-sm text-muted-foreground">{CATEGORY[item.category]}, {STATUS[item.status].toLowerCase()}, <PlayDate iso={item.submittedAt} /></p></li>)}</ul> : <p className="mt-1 text-muted-foreground">Nothing yet. Only you can see this list.</p>}
      </section>
    </main>
  </div>;
}
