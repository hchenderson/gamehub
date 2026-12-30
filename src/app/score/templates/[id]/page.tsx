import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/header";
import { TemplateForm } from "@/components/score/template-form";
import { getGames } from "@/services/game-service";
import { getScoreTemplate } from "@/services/score-pad-service";

export const dynamic = "force-dynamic";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [template, games] = await Promise.all([getScoreTemplate(id), getGames()]);
  if (!template) notFound();
  return <div className="flex w-full flex-col">
    <div className="px-4 pt-6 md:px-8"><Link href="/score" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4" />Keep score</Link></div>
    <div className="-mt-4"><Header title={template.name} description={template.canEdit ? undefined : "Someone else made this one, so your changes save as a copy."} /></div>
    <main className="px-4 py-4 md:px-8 md:py-6"><TemplateForm template={template} games={games.map(({ id: gameId, name }) => ({ id: gameId, name }))} /></main>
  </div>;
}
