import { stableIndex } from "@/lib/box-color";
import { cn } from "@/lib/utils";

const COLORS = ["#c5473a", "#2f6fb5", "#e0a92e", "#3f8d5a", "#7d5aa6", "#d57a35", "#2a8d8f", "#c0608c", "#7a8c2e", "#8a5a3c", "#5b6f86", "#3a3f47"];

/** Each player gets one lasting piece color, derived from their player record. */
export function Meeple({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-7 w-7 shrink-0", className)} fill={COLORS[stableIndex(id, COLORS.length)]}>
      <path d="M16 3a5 5 0 0 1 4.8 6.4c2.9 1 7.7 3 8.2 5.2.4 2-2.3 2.7-6 2.7 1 3.7 3.6 7 4.6 10 .4 1.2-.3 1.7-1.4 1.7h-6.7c-.9 0-1.3-.4-1.7-1.2L16 24.3l-1.8 3.5c-.4.8-.8 1.2-1.7 1.2H5.8c-1.1 0-1.8-.5-1.4-1.7 1-3 3.6-6.3 4.6-10-3.7 0-6.4-.7-6-2.7.5-2.2 5.3-4.2 8.2-5.2A5 5 0 0 1 16 3Z" />
    </svg>
  );
}
