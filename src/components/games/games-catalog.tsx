"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Clock, PackageCheck, Palette, Search, Star, Users } from "lucide-react";
import type { Game } from "@/services/game-service";
import { AddGameDialog } from "@/components/games/add-game-dialog";
import { EditGameDialog } from "@/components/games/edit-game-dialog";
import { GameMetadataDialog } from "@/components/games/game-metadata-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PAGE_SIZE = 12;

export function GamesCatalog({ games: allGames }: { games: Game[] }) {
  const [name, setName] = useState("");
  const [mechanic, setMechanic] = useState("");
  const [players, setPlayers] = useState("");
  const [minutes, setMinutes] = useState("");
  const [boxColor, setBoxColor] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [status, setStatus] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);

  const games = useMemo(() => {
    const playerCount = Number(players);
    const duration = Number(minutes);
    return allGames.filter((game) =>
      (!name || game.name.toLocaleLowerCase().includes(name.toLocaleLowerCase()))
      && (!mechanic || game.gameMechanic.toLocaleLowerCase().includes(mechanic.toLocaleLowerCase()))
      && (!boxColor || game.boxColor.toLocaleLowerCase().includes(boxColor.toLocaleLowerCase()))
      && (!players || (Number.isFinite(playerCount) && game.minPlayers <= playerCount && game.maxPlayers >= playerCount))
      && (!minutes || (Number.isFinite(duration) && game.minTime <= duration && game.maxTime >= duration))
      && (!favoritesOnly || game.isFavorite)
      && (status === "all" || game.collectionStatus === status)
      && (availability === "all" || game.availability === availability)
    ).sort((left, right) => sort === "newest"
      ? String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""))
      : sort === "players"
        ? left.minPlayers - right.minPlayers || left.name.localeCompare(right.name)
        : left.name.localeCompare(right.name));
  }, [allGames, availability, boxColor, favoritesOnly, mechanic, minutes, name, players, sort, status]);

  const pageCount = Math.max(1, Math.ceil(games.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleGames = games.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const updateFilter = (update: () => void) => { update(); setPage(1); };

  if (!allGames.length) return <div className="flex min-h-72 items-center justify-center rounded-lg border border-dashed"><div className="space-y-3 text-center"><h2 className="text-2xl font-bold">Your library is empty</h2><p className="text-sm text-muted-foreground">Add a game manually or import its metadata from BoardGameGeek.</p><AddGameDialog /></div></div>;

  return <div className="space-y-6">
    <section aria-label="Game filters" className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-2"><Label htmlFor="game-name-filter">Name</Label><Input id="game-name-filter" value={name} onChange={(event) => updateFilter(() => setName(event.target.value))} placeholder="Search games" /></div>
      <div className="space-y-2"><Label htmlFor="game-mechanic-filter">Mechanic</Label><Input id="game-mechanic-filter" value={mechanic} onChange={(event) => updateFilter(() => setMechanic(event.target.value))} placeholder="Deck building" /></div>
      <div className="space-y-2"><Label htmlFor="game-color-filter">Box color</Label><Input id="game-color-filter" value={boxColor} onChange={(event) => updateFilter(() => setBoxColor(event.target.value))} placeholder="Blue" /></div>
      <div className="space-y-2"><Label htmlFor="game-player-filter">Player count</Label><Input id="game-player-filter" type="number" min={1} value={players} onChange={(event) => updateFilter(() => setPlayers(event.target.value))} /></div>
      <div className="space-y-2"><Label htmlFor="game-time-filter">Available minutes</Label><Input id="game-time-filter" type="number" min={1} value={minutes} onChange={(event) => updateFilter(() => setMinutes(event.target.value))} /></div>
      <div className="space-y-2"><Label htmlFor="game-status-filter">Collection</Label><select id="game-status-filter" className="h-10 w-full rounded-md border bg-background px-3" value={status} onChange={(event) => updateFilter(() => setStatus(event.target.value))}><option value="all">All</option><option value="owned">Owned</option><option value="wishlist">Wishlist</option><option value="borrowed">Borrowed</option></select></div>
      <div className="space-y-2"><Label htmlFor="game-availability-filter">Availability</Label><select id="game-availability-filter" className="h-10 w-full rounded-md border bg-background px-3" value={availability} onChange={(event) => updateFilter(() => setAvailability(event.target.value))}><option value="all">All</option><option value="available">Available</option><option value="loaned">Loaned</option><option value="unavailable">Unavailable</option></select></div>
      <div className="space-y-2"><Label htmlFor="game-sort">Sort</Label><select id="game-sort" className="h-10 w-full rounded-md border bg-background px-3" value={sort} onChange={(event) => setSort(event.target.value)}><option value="name">Name</option><option value="newest">Newest</option><option value="players">Player count</option></select></div>
      <div className="flex items-center gap-2"><Checkbox id="favorite-games" checked={favoritesOnly} onCheckedChange={(checked) => updateFilter(() => setFavoritesOnly(Boolean(checked)))} /><Label htmlFor="favorite-games">Favorites only</Label></div>
    </section>

    {!visibleGames.length ? <div className="py-16 text-center text-muted-foreground"><Search className="mx-auto mb-3 h-10 w-10" /><p>No games match those filters.</p></div> : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visibleGames.map((game) => <Card key={game.id} className="flex flex-col overflow-hidden">
      {game.imageUrl && <div role="img" aria-label={`${game.name} box art`} className="h-40 bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(game.imageUrl)})` }} />}
      <CardHeader><div className="flex items-start justify-between gap-2"><CardTitle className="text-xl">{game.name}</CardTitle>{game.isFavorite && <Star aria-label="Favorite" className="h-5 w-5 shrink-0 fill-yellow-400 text-yellow-500" />}</div><CardDescription>{game.gameMechanic}</CardDescription><div className="flex flex-wrap gap-1"><Badge variant="outline">{game.collectionStatus}</Badge><Badge variant={game.availability === "available" ? "secondary" : "outline"}>{game.availability}</Badge>{game.kind === "expansion" && <Badge>Expansion</Badge>}</div></CardHeader>
      <CardContent className="flex-1 space-y-3 text-sm"><p className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" />{game.minPlayers}–{game.maxPlayers} players</p><p className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" />{game.minTime}–{game.maxTime} minutes</p><p className="flex items-center gap-2"><Palette className="h-4 w-4 text-muted-foreground" />{game.boxColor}</p><p className="flex items-center gap-2"><PackageCheck className="h-4 w-4 text-muted-foreground" />{game.yearPublished ?? "Year unknown"}</p></CardContent>
      <CardFooter className="flex flex-wrap gap-2"><Button variant="outline" size="sm" asChild><Link href={`/games/${game.id}`}>Details</Link></Button><EditGameDialog game={game} /><GameMetadataDialog game={game} games={allGames} /></CardFooter>
    </Card>)}</div>}

    {pageCount > 1 && <nav aria-label="Game pages" className="flex items-center justify-center gap-3"><Button variant="outline" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><span className="text-sm text-muted-foreground">Page {currentPage} of {pageCount} · {games.length} games</span><Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Next</Button></nav>}
  </div>;
}
