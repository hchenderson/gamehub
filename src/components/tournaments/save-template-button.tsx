"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { saveTournamentTemplateAction } from "@/services/tournament-service";

export function SaveTemplateButton({ tournamentId }: { tournamentId: string }) {
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  return <div><Button size="sm" variant="outline" disabled={pending || saved} onClick={() => startTransition(async () => { setError(""); try { await saveTournamentTemplateAction(tournamentId); setSaved(true); } catch (caught) { setError(caught instanceof Error ? caught.message : "The template could not be saved."); } })}>{saved ? "Template saved" : "Save as template"}</Button>{error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}</div>;
}
