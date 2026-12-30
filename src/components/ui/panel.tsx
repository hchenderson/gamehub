import type { PropsWithChildren, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled white surface for settings and forms. */
export function Panel({ title, description, action, tone, className, children }: PropsWithChildren<{ title: string; description?: ReactNode; action?: ReactNode; tone?: "danger"; className?: string }>) {
  return (
    <section aria-label={title} className={cn("rounded-xl bg-card p-5 md:p-6", tone === "danger" && "border border-destructive/40 bg-transparent", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className={cn("text-xl font-bold", tone === "danger" && "text-destructive")}>{title}</h2>{description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}</div>
        {action}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

export function EmptyState({ title, children }: PropsWithChildren<{ title: string }>) {
  return <section className="rounded-xl bg-card p-8 md:p-12"><h2 className="text-2xl font-bold">{title}</h2>{children && <div className="mt-2 max-w-prose text-muted-foreground">{children}</div>}</section>;
}
