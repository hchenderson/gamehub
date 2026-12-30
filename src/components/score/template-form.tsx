"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PadTable } from "@/components/score/pad-table";
import { SettingsEditor } from "@/components/score/settings-editor";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, FormError, selectClass } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { changeSettings, describeSettings, padRows, seatPlayers, startingRounds, STARTERS } from "@/lib/score-pad";
import { errorText } from "@/lib/utils";
import { scoreTemplateSchema, type LiveScore, type ScoreSettings } from "@/schemas/score-pad";
import { archiveScoreTemplateAction, saveScoreTemplateAction, type ScoreTemplate } from "@/services/score-pad-service";

const TESTERS = [{ key: "a", name: "Player 1" }, { key: "b", name: "Player 2" }];
const tryOut = (settings: ScoreSettings): LiveScore => ({ gameId: "try", settings, players: TESTERS, seats: seatPlayers(settings.scoring, TESTERS), rounds: startingRounds(settings), end: {}, startedAt: new Date(0).toISOString(), playedMinutes: 0, resumedAt: null });

export function TemplateForm({ games, template, starterId }: { games: Array<{ id: string; name: string }>; template?: ScoreTemplate; starterId?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const starter = STARTERS.find((candidate) => candidate.id === starterId) ?? STARTERS[0]!;
  const [name, setName] = useState(template?.name ?? "");
  const [gameId, setGameId] = useState(template?.gameId ?? "");
  const [settings, setSettings] = useState(template?.settings ?? starter.settings);
  const [trial, setTrial] = useState(() => tryOut(template?.settings ?? starter.settings));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const editable = !template || template.canEdit;

  const apply = (next: ScoreSettings) => {
    setError(""); setSettings(next);
    setTrial((current) => next.scoring !== current.settings.scoring || (next.rounds === "none") !== (current.settings.rounds === "none") ? tryOut(next) : changeSettings(current, next));
  };
  const save = async () => {
    const input = scoreTemplateSchema.safeParse({ name, gameId: gameId || null, settings });
    if (!input.success) { setError(input.error.issues[0]?.message ?? "Check the details and try again."); return; }
    setSaving(true);
    try { await saveScoreTemplateAction(editable ? template?.id ?? null : null, input.data); toast({ title: "Template saved" }); router.push("/score"); }
    catch (caught) { setError(errorText(caught, "The template wasn't saved. Try again.")); setSaving(false); }
  };
  const remove = async () => {
    setSaving(true);
    try { await archiveScoreTemplateAction(template!.id); toast({ title: "Template removed" }); router.push("/score"); }
    catch (caught) { setError(errorText(caught, "The template wasn't removed. Try again.")); setSaving(false); }
  };

  return <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-[1fr_22rem]">
    <div className="min-w-0 space-y-8">
      {!template && <Field id="starter" label="Start from"><select id="starter" className={selectClass} defaultValue={starter.id} onChange={(event) => apply(STARTERS.find((candidate) => candidate.id === event.target.value)!.settings)}>{STARTERS.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="template-name" label="Template name"><Input id="template-name" maxLength={80} placeholder="Family rules" value={name} onChange={(event) => { setError(""); setName(event.target.value); }} className="h-11 bg-card" /></Field>
        <Field id="template-game" label="Which game is it for?"><select id="template-game" className={selectClass} value={gameId} onChange={(event) => setGameId(event.target.value)}><option value="">Any game</option>{games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}</select></Field>
      </div>
      <SettingsEditor settings={settings} onChange={apply} />
    </div>
    <div className="space-y-4 lg:sticky lg:top-9 lg:self-start">
      <div><h2 className="text-xl font-bold">Try it out</h2><p className="text-sm text-muted-foreground">{describeSettings(settings)}. Nothing you enter here is saved.</p></div>
      <PadTable key={`${settings.scoring}-${settings.rounds}-${padRows(settings).round.length > 1}`} label="Try the pad" game={trial} onChange={(change) => setTrial(change)} />
      <FormError>{error}</FormError>
      <Button className="h-12 w-full text-base" disabled={saving} onClick={save}>{saving ? "Saving…" : editable ? "Save template" : "Save as a copy"}</Button>
      {template && editable && <ConfirmButton variant="ghost" className="w-full text-destructive" disabled={saving} title="Remove this template?" description="Games already scored with it aren't affected." action="Remove template" onConfirm={remove}>Remove template</ConfirmButton>}
    </div>
  </div>;
}
