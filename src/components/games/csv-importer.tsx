"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { GameBox, range } from "@/components/games/game-box";
import { Button } from "@/components/ui/button";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { useToast } from "@/hooks/use-toast";
import { CSV_TEMPLATE, gameKey, inBatches, readGames, type CsvRow } from "@/lib/game-csv";
import { cn, errorText } from "@/lib/utils";
import { importGamesAction } from "@/services/game-service";

const games = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;
const joined = (words: string[]) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/** Spreadsheet programs on Windows often save CSV files in an older encoding, so fall back to that. */
async function readText(file: File) {
  const bytes = await file.arrayBuffer();
  const start = new Uint8Array(bytes.slice(0, 2));
  if (start[0] === 0x50 && start[1] === 0x4b) throw new Error("That's an Excel or Numbers file. Save or export it as CSV first, then upload that.");
  if (start[0] === 0xff && start[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1252").decode(bytes); }
}

export function CsvImporter({ householdNames, personalNames }: { householdNames: string[]; personalNames: string[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [left, setLeft] = useState<Set<number>>(new Set());
  const [scope, setScope] = useState<"household" | "personal">("household");
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const open = async (file?: File) => {
    if (!file) return;
    setError(""); setRows([]); setFileName("");
    if (file.size > 2_000_000) { setError("That file is over 2 MB, which is too big for a list of games."); return; }
    try {
      const result = readGames(await readText(file));
      if (result.error) { setError(result.error); return; }
      setRows(result.rows);
      setLeft(new Set(result.rows.filter((row) => row.notOwned).map((row) => row.line)));
      setFileName(file.name);
    } catch (caught) { setError(errorText(caught, "That file couldn't be read. Save it as CSV and try again.")); }
  };

  const owned = new Set((scope === "household" ? householdNames : personalNames).map(gameKey));
  const seen = new Set<string>();
  const checked = rows.map((row) => {
    const key = gameKey(row.name);
    const skip = row.problem ?? (owned.has(key) ? "Already on your shelf." : seen.has(key) ? "Listed twice in this file." : undefined);
    if (!skip) seen.add(key);
    return { ...row, skip };
  });
  const available = checked.filter((row) => !row.skip);
  const chosen = available.filter((row) => !left.has(row.line));
  const skipped = checked.filter((row) => row.skip);

  const save = async () => {
    setError(""); setSaving(true);
    let added = 0;
    try {
      for (const batch of inBatches(chosen.map((row) => row.game!))) added += (await importGamesAction(batch, scope)).added;
      toast({ title: `${games(added)} added to the shelf` });
      router.push("/games");
    } catch (caught) {
      setError(added ? `${games(added)} were added, then the rest didn't save. Try again, and the ones already added will be skipped.` : errorText(caught, "The games weren't added. Try again."));
      setSaving(false);
      router.refresh();
    }
  };

  const input = <input ref={picker} id="csv-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" aria-hidden tabIndex={-1} onChange={(event) => { void open(event.target.files?.[0]); event.target.value = ""; }} />;

  if (!rows.length) return <div className="max-w-2xl space-y-6">
    {input}
    <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void open(event.dataTransfer.files[0]); }} className={cn("rounded-xl border-2 border-dashed border-input bg-card p-8 text-center md:p-12", dragging && "border-primary bg-secondary")}>
      <FileUp aria-hidden className="mx-auto h-10 w-10 text-primary" />
      <Button className="mt-4 h-12 px-6 text-base" onClick={() => picker.current?.click()}>Choose a CSV file</Button>
      <p className="mt-3 hidden text-muted-foreground sm:block">Or drop one here.</p>
    </div>
    <FormError>{error}</FormError>
    <section aria-labelledby="csv-help" className="space-y-3">
      <h2 id="csv-help" className="text-xl font-bold">What to put in the file</h2>
      <p>One game per row, with headings in the first row. Only <strong>Name</strong> is needed. You can also include the kind of game, players, minutes, box color, favorite, year and status.</p>
      <p>A collection export from BoardGameGeek works as it is.</p>
      <Button asChild variant="outline"><a href={`data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`} download="board-games.csv">Download a starter file</a></Button>
    </section>
  </div>;

  return <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[1fr_19rem]">
    {input}
    <div className="order-2 min-w-0 space-y-10 lg:order-1">
      <section aria-labelledby="csv-ready">
        <h2 id="csv-ready" className="text-xl font-bold">{available.length ? "Ready to add" : "Nothing new to add"}</h2>
        {available.length ? <ul className="mt-2 divide-y">{available.map((row) => { const game = row.game!; return <li key={row.line}><label className="flex min-h-16 cursor-pointer items-center gap-4 py-2.5">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={!left.has(row.line)} disabled={saving} onChange={() => setLeft((current) => { const next = new Set(current); if (!next.delete(row.line)) next.add(row.line); return next; })} />
          <GameBox game={{ name: row.name, boxColor: game.boxColor ?? "", imageUrl: game.imageUrl }} className="w-11 shrink-0 rounded-[3px]" />
          <span className="min-w-0 flex-1"><span className="block font-medium leading-snug">{row.name}</span>
            <span className="block text-sm text-muted-foreground">{range(Number(game.minPlayers), Number(game.maxPlayers))} players, {range(Number(game.minTime), Number(game.maxTime))} minutes{game.gameMechanic && game.gameMechanic !== "Board game" ? `, ${game.gameMechanic}` : ""}{game.collectionStatus === "wishlist" ? ", wishlist" : game.collectionStatus === "borrowed" ? ", borrowed" : ""}{game.kind === "expansion" ? ", expansion" : ""}</span>
            {row.notOwned ? <span className="block text-sm">The file says you don&apos;t own this one.</span> : row.guessed.length > 0 && <span className="block text-sm">Not in the file: {joined(row.guessed)}</span>}
          </span>
        </label></li>; })}</ul> : <p className="mt-2 text-muted-foreground">Every game in this file is already on your shelf or can&apos;t be read.</p>}
      </section>
      {skipped.length > 0 && <section aria-labelledby="csv-skipped"><h2 id="csv-skipped" className="text-xl font-bold">Won&apos;t be added</h2><ul className="mt-2 divide-y">{skipped.map((row) => <li key={row.line} className="py-3"><p className="font-medium">{row.name}</p><p className="text-sm text-muted-foreground">{row.skip}{row.problem ? ` Line ${row.line} of the file.` : ""}</p></li>)}</ul></section>}
    </div>
    <div className="order-1 space-y-5 lg:sticky lg:top-9 lg:order-2 lg:self-start">
      <div><p className="truncate text-sm text-muted-foreground">{fileName}</p><p className="font-headline text-3xl font-extrabold tracking-[-0.03em]">{games(chosen.length)}</p></div>
      <Field id="csv-owner" label="They belong to"><select id="csv-owner" className={selectClass} disabled={saving} value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}><option value="household">The household</option><option value="personal">Just me</option></select></Field>
      {chosen.some((row) => row.guessed.length > 0) && <p className="text-sm text-muted-foreground">Where the file has no players or minutes, games are added as 2 to 4 players and 30 to 60 minutes. You can edit any game later.</p>}
      <FormError>{error}</FormError>
      <Button className="h-12 w-full text-base" disabled={saving || !chosen.length} onClick={save}>{saving ? "Adding…" : `Add ${games(chosen.length)}`}</Button>
      <Button variant="ghost" className="w-full" disabled={saving} onClick={() => picker.current?.click()}>Choose a different file</Button>
    </div>
  </div>;
}
