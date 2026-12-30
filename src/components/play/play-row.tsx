import Link from "next/link";
import { GameBox } from "@/components/games/game-box";
import { EditPlayLink } from "@/components/play/edit-play-link";
import { PlayDate } from "@/components/play-date";
import { resultHeadline } from "@/lib/calculations/plays";
import type { PlaySession } from "@/services/play-session-service";

export function PlayRow({ session, game, href, canEdit = false, showHousehold = false }: {
  session: PlaySession;
  game?: { name: string; boxColor: string; lettering?: string; imageUrl?: string };
  href?: string;
  canEdit?: boolean;
  showHousehold?: boolean;
}) {
  const name = game?.name ?? session.gameNameSnapshot;
  const headline = resultHeadline(session, name);
  return (
    <li className="flex items-center gap-4 py-3">
      <GameBox game={game ?? { name, boxColor: "" }} className="w-11 rounded-[3px]" />
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{href ? <Link href={href} className="hover:underline">{headline}</Link> : headline}</p>
        <p className="truncate text-sm text-muted-foreground"><PlayDate iso={session.playedAt} />{showHousehold && session.householdName ? ` at ${session.householdName}` : ""} with {session.players.map((player) => player.name).join(", ")}</p>
      </div>
      {canEdit && session.canEdit !== false && <EditPlayLink id={session.id} label={headline} />}
    </li>
  );
}
