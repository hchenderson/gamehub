import { Crown } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { rankedPlayers } from "@/lib/calculations/plays";
import type { PlaySession } from "@/services/play-session-service";
import { cn } from "@/lib/utils";

/** One play written out like the pad in the box. */
export function ScoreSheet({ session, className }: { session: PlaySession; className?: string }) {
  const cooperative = session.resultType === "cooperative";
  return (
    <ol className={cn("divide-y", className)}>
      {rankedPlayers(session.players).map((player) => {
        const extra = [player.team, player.role, player.faction].filter(Boolean).join(", ");
        return <li key={player.playerId} className="flex min-h-11 items-center gap-3 py-1.5">
          <Meeple id={player.playerId} className="h-6 w-6" />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate", player.isWinner && "font-semibold")}>{player.name}</span>
            {extra && <span className="block truncate text-sm text-muted-foreground">{extra}</span>}
          </span>
          {player.isWinner && !cooperative && <Crown aria-label="Winner" className="h-5 w-5 fill-gold text-gold" />}
          <span className={cn("min-w-10 text-right font-headline text-lg tabular-nums", player.isWinner ? "font-extrabold" : "text-muted-foreground")}>{player.score}</span>
        </li>;
      })}
    </ol>
  );
}
