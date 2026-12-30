"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, Star } from "lucide-react";
import type { Game } from "@/services/game-service";
import { GameDialog } from "@/components/games/game-dialog";
import { GameBox } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 48;
const PLAYER_COUNTS = [1, 2, 3, 4, 5, 6, 8];
const TIMES = [30, 60, 90, 120];
const START = { name: "", players: 0, minutes: 0, favorites: false, mechanic: "", boxColor: "", status: "all", availability: "all", sort: "name" };
const selectClass = "h-11 w-full rounded-md border border-input bg-card px-3";

const collectionNote = (game: Game) => game.activeLoanId ? `Lent to ${game.loanedTo ?? "someone"}`
  : game.collectionStatus === "wishlist" ? "Wishlist"
  : game.collectionStatus === "borrowed" ? "Borrowed"
  : game.availability === "unavailable" ? "Unavailable"
  : game.kind === "expansion" ? "Expansion" : "";

function Chip({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return <button type="button" aria-pressed={active} aria-label={label} onClick={onClick} className={cn("flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", active && "border-primary bg-primary text-primary-foreground")}>{children}</button>;
}

function GameGrid({ title, note, games }: { title?: string; note?: string; games: Game[] }) {
  const [shown, setShown] = useState(PAGE_SIZE);
  if (!games.length) return null;
  return <section aria-label={title ?? "Games"}>
    {title && <div className="mb-4"><h2 className="text-xl font-bold">{title}</h2>{note && <p className="text-sm text-muted-foreground">{note}</p>}</div>}
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
      {games.slice(0, shown).map((game) => {
        const status = collectionNote(game);
        return <li key={game.id}>
          <Link href={`/games/${game.id}`} className="group block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <GameBox game={game} details={game} className={cn("transition-transform group-hover:-translate-y-1", status && status !== "Expansion" && "opacity-60")} />
            <span className={cn("mt-2 block font-medium leading-snug group-hover:underline", !game.imageUrl && "sr-only")}>{game.name}</span>
            <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">{game.gameMechanic}</span>
          </Link>
          {(status || game.ownershipScope === "personal") && <p className="text-sm font-medium">{[status, game.ownershipScope === "personal" ? `${game.ownerDisplayName ?? "Owner"}'s copy` : ""].filter(Boolean).join(", ")}</p>}
        </li>;
      })}
    </ul>
    {games.length > shown && <Button variant="outline" className="mt-6" onClick={() => setShown(shown + PAGE_SIZE)}>Show more games</Button>}
  </section>;
}

export function GamesCatalog({ games: allGames }: { games: Game[] }) {
  const [filters, setFilters] = useState(START);
  const [showMore, setShowMore] = useState(false);
  const set = (change: Partial<typeof START>) => setFilters((current) => ({ ...current, ...change }));
  const extraCount = [filters.mechanic, filters.boxColor, filters.status !== "all", filters.availability !== "all"].filter(Boolean).length;
  const filtering = extraCount > 0 || Boolean(filters.name || filters.players || filters.minutes || filters.favorites);

  const games = useMemo(() => {
    const has = (value: string, search: string) => value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
    return allGames.filter((game) => has(game.name, filters.name)
      && has(game.gameMechanic, filters.mechanic)
      && has(game.boxColor, filters.boxColor)
      && (!filters.players || (game.minPlayers <= filters.players && game.maxPlayers >= filters.players))
      && (!filters.minutes || game.minTime <= filters.minutes)
      && (!filters.favorites || game.isFavorite)
      && (filters.status === "all" || game.collectionStatus === filters.status)
      && (filters.availability === "all" || game.availability === filters.availability),
    ).sort((a, b) => (filters.sort === "newest" ? String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))
      : filters.sort === "players" ? a.minPlayers - b.minPlayers
      : filters.sort === "shortest" ? a.maxTime - b.maxTime : 0) || a.name.localeCompare(b.name));
  }, [allGames, filters]);

  if (!allGames.length) return <div className="rounded-xl bg-card p-8 md:p-12"><h2 className="text-2xl font-bold">Your shelf is empty</h2><p className="mb-5 mt-2 text-muted-foreground">Add the games you own to start logging plays.</p><div className="flex flex-wrap gap-2"><GameDialog /><Button asChild variant="outline"><Link href="/games/import">Upload a list</Link></Button></div></div>;

  const personal = games.filter((game) => game.ownershipScope === "personal");
  const household = games.filter((game) => game.ownershipScope !== "personal");

  return <div className="space-y-8">
    <section aria-label="Find a game" className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1"><Search aria-hidden className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search games" type="search" value={filters.name} onChange={(event) => set({ name: event.target.value })} placeholder="Search games" className="h-12 bg-card pl-11 text-base" /></div>
        <Button variant="outline" className="h-12 bg-card" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}><SlidersHorizontal />Filters{extraCount > 0 && ` (${extraCount})`}</Button>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div role="group" aria-label="Number of players" className="flex flex-wrap items-center gap-1.5"><span className="mr-1 w-full text-sm text-muted-foreground sm:w-auto">Players</span>{PLAYER_COUNTS.map((count) => <Chip key={count} active={filters.players === count} label={`${count} ${count === 1 ? "player" : "players"}`} onClick={() => set({ players: filters.players === count ? 0 : count })}>{count}</Chip>)}</div>
        <div role="group" aria-label="Time available" className="flex flex-wrap items-center gap-1.5"><span className="mr-1 w-full text-sm text-muted-foreground sm:w-auto">Minutes</span>{TIMES.map((minutes) => <Chip key={minutes} active={filters.minutes === minutes} label={`${minutes} minutes`} onClick={() => set({ minutes: filters.minutes === minutes ? 0 : minutes })}>{minutes}</Chip>)}</div>
        <Chip active={filters.favorites} onClick={() => set({ favorites: !filters.favorites })}><Star aria-hidden className="h-4 w-4" />Favorites</Chip>
      </div>
      {showMore && <div className="grid gap-4 rounded-xl bg-muted p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5"><Label htmlFor="filter-mechanic">Mechanic</Label><Input id="filter-mechanic" className="h-11 bg-card" value={filters.mechanic} onChange={(event) => set({ mechanic: event.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="filter-color">Box color</Label><Input id="filter-color" className="h-11 bg-card" value={filters.boxColor} onChange={(event) => set({ boxColor: event.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="filter-status">Collection</Label><select id="filter-status" className={selectClass} value={filters.status} onChange={(event) => set({ status: event.target.value })}><option value="all">Everything</option><option value="owned">Owned</option><option value="wishlist">Wishlist</option><option value="borrowed">Borrowed</option></select></div>
        <div className="space-y-1.5"><Label htmlFor="filter-availability">Availability</Label><select id="filter-availability" className={selectClass} value={filters.availability} onChange={(event) => set({ availability: event.target.value })}><option value="all">Any</option><option value="available">Available</option><option value="loaned">Lent out</option><option value="unavailable">Unavailable</option></select></div>
        <div className="space-y-1.5"><Label htmlFor="filter-sort">Sort by</Label><select id="filter-sort" className={selectClass} value={filters.sort} onChange={(event) => set({ sort: event.target.value })}><option value="name">Name</option><option value="newest">Newest first</option><option value="players">Fewest players</option><option value="shortest">Shortest</option></select></div>
      </div>}
      {filtering && <p className="flex items-center gap-3 text-sm text-muted-foreground" role="status">{games.length} of {allGames.length} games<button type="button" className="font-medium text-primary hover:underline" onClick={() => setFilters(START)}>Clear all</button></p>}
    </section>
    {!games.length && <p className="rounded-xl bg-card p-8 text-muted-foreground">No games match. Try fewer filters.</p>}
    <GameGrid title={personal.length ? "Household games" : undefined} games={household} />
    <GameGrid title="Personal games" note="The owner has to be at the table when one of these is played." games={personal} />
  </div>;
}
