import { Clock, Star, Users } from "lucide-react";
import { boxColors } from "@/lib/box-color";
import { letteringStyle } from "@/lib/lettering";
import { cn } from "@/lib/utils";

interface BoxGame { name: string; boxColor: string; lettering?: string; imageUrl?: string }

export const range = (low: number, high: number) => low === high ? String(low) : `${low}–${high}`;

/** The front of a game box, printed in the color recorded for that game. */
export function GameBox({ game, className, details }: {
  game: BoxGame;
  className?: string;
  details?: { minPlayers: number; maxPlayers: number; minTime: number; maxTime: number; isFavorite?: boolean };
}) {
  const { background, ink } = boxColors(game.boxColor, game.name);
  // Long single words shrink to fit instead of breaking mid-word.
  const longestWord = Math.max(...game.name.split(/\s+/).map((word) => word.length));
  const { scale, ...lettering } = letteringStyle(game.lettering);
  return (
    <div
      className={cn("relative flex aspect-[4/5] w-full flex-col overflow-hidden rounded-[5px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12),0_2px_0_rgb(0_0_0/0.18)]", className)}
      style={{ backgroundColor: background, color: ink, containerType: "inline-size" }}
    >
      {game.imageUrl && <div aria-hidden className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(game.imageUrl)})` }} />}
      {!game.imageUrl && <>
        <span aria-hidden className="absolute inset-[5cqw] rounded-[3px] border opacity-30" style={{ borderColor: ink }} />
        <p className="line-clamp-4 break-words px-[11cqw] pt-[12cqw] leading-[0.98] tracking-[-0.02em]" style={{ ...lettering, fontSize: `${(Math.min(15, 126 / longestWord) * scale).toFixed(2)}cqw` }}>{game.name}</p>
      </>}
      {details && <p className="relative mt-auto flex items-center gap-[5cqw] bg-black/55 px-[9cqw] py-[6cqw] text-[max(11px,7.5cqw)] font-medium text-white">
        <span className="flex items-center gap-1"><Users aria-label="Players" className="h-[1.2em] w-[1.2em]" />{range(details.minPlayers, details.maxPlayers)}</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><Clock aria-label="Minutes" className="h-[1.2em] w-[1.2em]" />{range(details.minTime, details.maxTime)}</span>
        {details.isFavorite && <Star aria-label="Favorite" className="ml-auto h-[1.3em] w-[1.3em] shrink-0 fill-gold text-gold" />}
      </p>}
    </div>
  );
}
