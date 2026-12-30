"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { errorText } from "@/lib/utils";
import { completeTournamentAction } from "@/services/tournament-service";

export function FinishTournamentButton({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const finish = () => startTransition(async () => {
    setError("");
    try { await completeTournamentAction(tournamentId); router.refresh(); }
    catch (caught) { setError(errorText(caught, "It can't be finished yet. Make sure every match has a result.")); }
  });
  return <div><ConfirmButton disabled={pending} title="Crown the champion?" description="The standings are locked in, and results can't be changed afterward." action="Finish tournament" onConfirm={finish}><Crown aria-hidden />Finish</ConfirmButton>{error && <p role="alert" className="mt-1 max-w-56 text-sm text-destructive">{error}</p>}</div>;
}
