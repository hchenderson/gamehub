"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeLiveScores } from "@/lib/score-pad";
import type { LiveScore } from "@/schemas/score-pad";
import { getLiveGame, saveLiveGameAction, type LiveGame } from "@/services/score-pad-service";

export type SyncStatus = "saved" | "saving" | "waiting" | "closed";
interface Sync { base: LiveScore; known: string[]; mine: LiveScore; dirty: boolean }

const SAVE_DELAY = 1_000, RETRY_DELAY = 10_000, LOOK_DELAY = 15_000;

/** Keeps the pad on this device first, then in the household, and merges in scores entered on other phones. */
export function useLiveGame(initial: LiveGame) {
  const [game, setGame] = useState(initial.game);
  const [status, setStatus] = useState<SyncStatus>("saved");
  const sync = useRef<Sync>({ base: initial.game, known: [initial.saveId], mine: initial.game, dirty: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saving = useRef<Promise<boolean> | null>(null);
  const push = useRef<() => Promise<boolean>>(async () => true);
  const storageKey = `gamehub-live-score_${initial.id}`;

  const keep = useCallback(() => {
    const { dirty, ...rest } = sync.current;
    try { if (dirty) window.localStorage.setItem(storageKey, JSON.stringify(rest)); else window.localStorage.removeItem(storageKey); } catch { /* Private browsing can refuse storage. */ }
  }, [storageKey]);

  const schedule = useCallback((delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void push.current(), delay);
  }, []);

  useEffect(() => {
    const send = async (): Promise<boolean> => {
      while (sync.current.dirty) {
        const sending = sync.current.mine;
        const saveId = crypto.randomUUID();
        setStatus("saving");
        try {
          const known = sync.current.known;
          sync.current.known = [...known.slice(-20), saveId];
          keep();
          const result = await saveLiveGameAction(initial.id, known, saveId, sending);
          if ("closed" in result) { sync.current.dirty = false; keep(); setStatus("closed"); return false; }
          if ("newer" in result) {
            const mine = mergeLiveScores(sync.current.base, sync.current.mine, result.newer.game);
            sync.current = { base: result.newer.game, known: [result.newer.saveId], mine, dirty: true };
            setGame(mine);
          } else {
            sync.current = { ...sync.current, base: sending, known: [saveId], dirty: sync.current.mine !== sending };
          }
          keep();
        } catch {
          setStatus("waiting");
          schedule(RETRY_DELAY);
          return false;
        }
      }
      setStatus("saved");
      return true;
    };
    push.current = () => saving.current ??= send().finally(() => { saving.current = null; });

    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as Omit<Sync, "dirty"> | null;
      if (stored?.mine?.rounds && stored.base && stored.known) {
        sync.current = { ...stored, dirty: true };
        // Scores that never reached the household are only readable after mounting.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setGame(stored.mine);
        void push.current();
      }
    } catch { /* An unreadable copy is ignored in favor of the saved one. */ }

    const look = async () => {
      if (document.hidden || sync.current.dirty || saving.current) return;
      const seen = sync.current.known;
      try {
        const latest = await getLiveGame(initial.id);
        if (sync.current.dirty || sync.current.known !== seen) return;
        if (!latest) { setStatus("closed"); return; }
        if (seen.includes(latest.saveId)) return;
        sync.current = { base: latest.game, known: [latest.saveId], mine: latest.game, dirty: false };
        setGame(latest.game);
      } catch { /* Tried again on the next look. */ }
    };
    const back = () => { if (sync.current.dirty) void push.current(); else void look(); };
    const interval = setInterval(look, LOOK_DELAY);
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(interval); clearTimeout(timer.current); window.removeEventListener("online", back); document.removeEventListener("visibilitychange", back); };
  }, [initial.id, keep, schedule, storageKey]);

  const update = useCallback((change: (game: LiveScore) => LiveScore) => {
    const next = change(sync.current.mine);
    if (next === sync.current.mine) return;
    sync.current = { ...sync.current, mine: next, dirty: true };
    setGame(next);
    keep();
    schedule(SAVE_DELAY);
  }, [keep, schedule]);

  /** Saves now. False means the latest scores are only on this device. */
  const flush = useCallback(async () => { clearTimeout(timer.current); return await push.current() && (!sync.current.dirty || push.current()); }, []);
  const latest = useCallback(() => sync.current.mine, []);
  return { game, status, update, flush, latest };
}
