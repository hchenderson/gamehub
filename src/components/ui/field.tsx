import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const selectClass = "h-11 w-full rounded-md border border-input bg-card px-3 disabled:opacity-60";

/** A labelled form control with an optional hint underneath. */
export function Field({ id, label, hint, className, children }: { id: string; label: string; hint?: ReactNode; className?: string; children: ReactNode }) {
  return <div className={cn("min-w-0 space-y-1.5", className)}><Label htmlFor={id}>{label}</Label>{children}{hint && <p className="text-sm text-muted-foreground">{hint}</p>}</div>;
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 font-medium text-destructive">{children}</p> : null;
}
