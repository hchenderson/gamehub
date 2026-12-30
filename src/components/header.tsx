import type { PropsWithChildren, ReactNode } from "react";

/** Page title with its actions. Rendered once at the top of every signed-in page. */
export function Header({ title, description, children }: PropsWithChildren<{ title: string; description?: ReactNode }>) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-2 pt-6 md:px-8 md:pt-9">
      <div className="min-w-0">
        <h1 className="break-words text-3xl font-extrabold tracking-[-0.025em] md:text-4xl">{title}</h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
