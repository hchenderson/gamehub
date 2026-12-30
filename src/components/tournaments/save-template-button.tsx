"use client";

import { errorText } from "@/lib/utils";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { saveTournamentTemplateAction } from "@/services/tournament-service";

export function SaveTemplateButton({ tournamentId }: { tournamentId: string }) {
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  return <div><Button variant="outline" disabled={pending || saved} onClick={() => startTransition(async () => { setError(""); try { await saveTournamentTemplateAction(tournamentId); setSaved(true); } catch (caught) { setError(errorText(caught, "The template wasn't saved. Try again.")); } })}>{saved ? "Template saved" : "Save as template"}</Button>{error && <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}</div>;
}
