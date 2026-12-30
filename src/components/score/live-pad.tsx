"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { FinishGame } from "@/components/score/finish-game";
import { PadTable } from "@/components/score/pad-table";
import { SettingsEditor } from "@/components/score/settings-editor";
import { TablePicker, tableProblem, type Table } from "@/components/score/table-picker";
import { useLiveGame, type SyncStatus } from "@/components/score/use-live-game";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/field";
import { useToast } from "@/hooks/use-toast";
import { changeSettings, finishedSeats, hasEntries, newRound, putAway, toPlayDraft } from "@/lib/score-pad";
import type { PlayDraft } from "@/lib/play-draft";
import { cn, errorText } from "@/lib/utils";
import { scoreSettingsSchema, type LiveScore, type ScoreSettings } from "@/schemas/score-pad";
import type { Game } from "@/services/game-service";
import { addPlaySession, type AddPlaySessionData } from "@/services/play-session-service";
import type { HouseholdPlayer } from "@/services/player-service";
import { closeLiveGameAction, saveScoreTemplateAction, type LiveGame } from "@/services/score-pad-service";
import type { Tournament } from "@/services/tournament-service";

const STATUS: Record<SyncStatus, string> = { saved: "Saved", saving: "Saving…", waiting: "Kept on this device until it can be saved", closed: "" };

/** Stops the screen from going dark between turns, where the phone allows it. */
function useScreenOn() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false;
    const hold = async () => {
      if (document.hidden) return;
      try { const next = await navigator.wakeLock?.request("screen"); if (gone) void next?.release(); else lock = next; } catch { /* Low battery or an older phone. */ }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => { gone = true; document.removeEventListener("visibilitychange", hold); void lock?.release(); };
  }, []);
}

export function LivePad({ initial, game: boardGame, players, tournaments }: { initial: LiveGame; game?: Game; players: HouseholdPlayer[]; tournaments: Tournament[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const { game, status, update, flush, latest } = useLiveGame(initial);
  const [finishing, setFinishing] = useState<PlayDraft | null>(null);
  const [scoring, setScoring] = useState<ScoreSettings | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useScreenOn();

  const name = boardGame?.name ?? "This game";
  const usual = boardGame?.maxTime ?? 60;
  const { settings, rounds } = game;
  const started = rounds.some((round) => hasEntries(round.cells)) || hasEntries(game.end);
  const reached = finishedSeats(game);
  const allIn = settings.rounds === "fixed" && rounds.length > 0 && rounds.every((round) => hasEntries(round.cells));
  const word = settings.roundName.toLocaleLowerCase();

  /** Entering anything starts the clock again after the game was put away. */
  const change = (edit: (current: LiveScore) => LiveScore) => { setError(""); update((current) => ({ ...edit(current), resumedAt: current.resumedAt ?? new Date().toISOString() })); };

  const saveForLater = async () => {
    setBusy(true); setError("");
    update((current) => putAway(current, usual));
    if (await flush()) { toast({ title: "Saved for later", description: `${name} is waiting under Keep score.` }); router.push("/score"); return; }
    setBusy(false);
    setError("The latest scores are only on this device for now. They'll save when you're back online.");
  };
  const finish = async (play: AddPlaySessionData) => {
    if (!navigator.onLine) return "You're offline. The scores are kept on this device, so finish when you're back online.";
    await flush();
    try { await addPlaySession(play); } catch (caught) { return errorText(caught, "The play wasn't saved. Check that the game and its players are still available, then try again."); }
    // The play is already logged and can't be logged twice, so a failure here only leaves the pad listed.
    await closeLiveGameAction(initial.id, "finished").catch(() => undefined);
    toast({ title: "Play saved", description: `${name} is in the history.` });
    router.push(`/games/${game.gameId}`);
  };
  const discard = async () => {
    setBusy(true);
    try { await flush(); await closeLiveGameAction(initial.id, "discarded"); toast({ title: "Game discarded" }); router.push("/score"); }
    catch (caught) { setError(errorText(caught, "The game wasn't discarded. Try again.")); setBusy(false); }
  };
  const saveTemplate = async () => {
    setBusy(true); setError("");
    try { const id = await saveScoreTemplateAction(null, { name: boardGame ? `${name} scoring`.slice(0, 80) : "New template", gameId: boardGame?.id ?? null, settings }); toast({ title: "Template saved", description: "You can rename it under Keep score." }); return id; }
    catch (caught) { setError(errorText(caught, "The template wasn't saved. Try again.")); }
    finally { setBusy(false); }
  };
  const applyScoring = () => {
    const checked = scoreSettingsSchema.safeParse(scoring);
    if (!checked.success) { setError(checked.error.issues[0]?.message ?? "Check the scoring."); return; }
    change((current) => changeSettings(current, checked.data));
    setScoring(null);
  };
  const applyTable = () => {
    const problem = tableProblem(table!, boardGame, players);
    if (problem) { setError(problem); return; }
    change((current) => ({ ...current, ...table! }));
    setTable(null);
  };

  if (status === "closed") return <div className="max-w-xl rounded-xl bg-card p-8"><h1 className="text-2xl font-bold">This game is over</h1><p className="mt-2 text-muted-foreground">It was finished or discarded, perhaps on another phone.</p><div className="mt-5 flex gap-2"><Button asChild><Link href={`/games/${game.gameId}`}>See {name}</Link></Button><Button asChild variant="outline"><Link href="/score">Keep score</Link></Button></div></div>;

  const finishButton = <Button className={cn("h-12 text-base", settings.rounds !== "open" && "col-span-2")} variant={reached.length || allIn || settings.rounds === "none" ? "default" : "outline"} disabled={busy || !started} onClick={() => { setError(""); setFinishing(toPlayDraft(latest(), initial.id, usual)); }}>Finish game</Button>;
  return <div className="space-y-4">
    <div className="flex items-center gap-3">
      <Button asChild variant="ghost" size="icon" className="-ml-2 shrink-0"><Link href="/score" aria-label="Back to Keep score"><ArrowLeft aria-hidden className="h-5 w-5" /></Link></Button>
      <div className="min-w-0 flex-1"><h1 className="truncate text-2xl font-extrabold tracking-[-0.025em] md:text-3xl">{name}</h1><p role="status" className="truncate text-sm text-muted-foreground">{game.resumedAt ? STATUS[status] : "Saved for later. Enter a score to carry on."}</p></div>
    </div>
    {(reached.length > 0 || allIn) && <p className="rounded-md bg-gold px-4 py-3 font-medium text-gold-foreground">{reached.length ? `${reached.map((seat) => seat.name).join(" and ")} reached ${settings.target}.` : `Every ${word} is scored.`} Finish the game when you&apos;re ready.</p>}
    <PadTable label={`${name} score pad`} game={game} onChange={change} disabled={busy} />
    {error && !scoring && !table && <FormError>{error}</FormError>}
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {settings.rounds === "open" && <Button className="h-12 text-base" variant={reached.length ? "outline" : "default"} disabled={busy || rounds.length >= 99} onClick={() => change((current) => ({ ...current, rounds: [...current.rounds, newRound(current.settings, current.rounds)] }))}><Plus aria-hidden />Next {word}</Button>}
      {finishButton}
      <Button className="col-span-2 h-12 text-base" variant="outline" disabled={busy} onClick={saveForLater}>Save for later</Button>
    </div>
    <div className="flex flex-wrap gap-x-1 border-t pt-3">
      <Button variant="ghost" disabled={busy} onClick={() => { setError(""); setTable({ players: game.players, seats: game.seats }); }}>Players</Button>
      <Button variant="ghost" disabled={busy} onClick={() => { setError(""); setScoring(settings); }}>Change scoring</Button>
      <Button variant="ghost" disabled={busy} onClick={saveTemplate}>Save as template</Button>
      <ConfirmButton variant="ghost" className="text-destructive" disabled={busy} title="Discard this game?" description="The scores leave Keep score and nothing is added to the play log." action="Discard game" onConfirm={discard}>Discard</ConfirmButton>
    </div>

    {finishing && <FinishGame initial={finishing} tournaments={tournaments.filter((tournament) => tournament.gameIds.includes(game.gameId))} onSave={finish} onClose={() => setFinishing(null)} />}
    <Dialog open={scoring !== null} onOpenChange={(open) => { if (!open) setScoring(null); }}><DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle className="text-2xl font-extrabold">Change scoring</DialogTitle><DialogDescription>For this game only. Scores already entered are kept and worked out again.</DialogDescription></DialogHeader>
      {scoring && <SettingsEditor settings={scoring} onChange={(next) => { setError(""); setScoring(next); }} underway />}
      <FormError>{error}</FormError><Button className="h-12 text-base" onClick={applyScoring}>Use this scoring</Button>
    </DialogContent></Dialog>
    <Dialog open={table !== null} onOpenChange={(open) => { if (!open) setTable(null); }}><DialogContent className="max-h-[92dvh] overflow-y-auto">
      <DialogHeader><DialogTitle className="text-2xl font-extrabold">Players</DialogTitle><DialogDescription>Add someone who joined late, or take someone off the pad.</DialogDescription></DialogHeader>
      {table && <TablePicker known={players} table={table} scoring={settings.scoring} onChange={(next) => { setError(""); setTable(next); }} />}
      <FormError>{error}</FormError><Button className="h-12 text-base" onClick={applyTable}>Update the pad</Button>
    </DialogContent></Dialog>
  </div>;
}
