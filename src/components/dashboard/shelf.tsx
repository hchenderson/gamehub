import Link from "next/link";
import { boxColors } from "@/lib/box-color";
import { letteringStyle } from "@/lib/lettering";

export interface ShelfGame { id: string; name: string; boxColor: string; lettering?: string; maxTime: number; plays: number; href?: string }

/** The collection as box spines: thicker means played more, taller means a longer game. */
export function Shelf({ games }: { games: ShelfGame[] }) {
  return (
    <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label="Your game shelf">
      <ul className="flex w-full min-w-max items-end gap-[3px] border-b-[10px] border-[#8a6237] px-2 pt-2 dark:border-[#6b4a2b]">
        {games.map((game) => {
          const { background, ink } = boxColors(game.boxColor, game.name);
          const { scale, ...lettering } = letteringStyle(game.lettering);
          const height = 132 + Math.min(game.maxTime, 180) * 0.4;
          const spine = <span className="block truncate" style={{ ...lettering, fontSize: 13 * scale, writingMode: "vertical-rl", lineHeight: 1.15, maxHeight: height - 24 }}>{game.name}</span>;
          const width = 26 + Math.min(game.plays, 12) * 4;
          const style = { backgroundColor: background, color: ink, height };
          const className = "flex items-start justify-center overflow-hidden rounded-t-[3px] py-3 shadow-[inset_-3px_0_0_rgb(0_0_0/0.16),inset_1px_0_0_rgb(255_255_255/0.2)]";
          const label = `${game.name}, ${game.plays} ${game.plays === 1 ? "play" : "plays"}`;
          return <li key={game.id} style={{ flex: `${width} 0 ${width}px`, maxWidth: width * 1.7 }}>
            {game.href
              ? <Link href={game.href} title={label} aria-label={label} style={style} className={`${className} transition-transform hover:-translate-y-1.5 focus-visible:-translate-y-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring`}>{spine}</Link>
              : <div title={label} style={style} className={className}>{spine}</div>}
          </li>;
        })}
      </ul>
    </div>
  );
}
