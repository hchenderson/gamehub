"use client";

import { ArrowRight, Delete } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PadKey = string;
const KEYS: PadKey[] = ["7", "8", "9", "-1", "4", "5", "6", "+1", "1", "2", "3", "+5", "sign", "0", "back", "plus"];
const NAMES: Record<string, string> = { sign: "Switch between plus and minus", back: "Delete", plus: "Add another amount", "-1": "Take away 1", "+1": "Add 1", "+5": "Add 5" };
const FACES: Record<string, React.ReactNode> = { sign: "±", back: <Delete aria-hidden className="h-5 w-5" />, plus: "+", "-1": "−1" };

/** Number keys for the pad, because phone keyboards have no minus sign and cover the scores. */
export function Keypad({ title, text, onKey, onNext, onClose }: { title: string; text: string; onKey: (key: PadKey) => void; onNext: () => void; onClose: () => void }) {
  return <div role="group" aria-label={`Enter ${title}`} className="fixed inset-x-0 bottom-0 z-50 border-t bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(0_0_0/0.14)] md:inset-x-auto md:bottom-6 md:right-6 md:w-80 md:rounded-xl md:border md:pb-3">
    <div className="mb-2 flex items-baseline justify-between gap-3 px-1"><p className="min-w-0 truncate text-sm font-medium">{title}</p><output aria-live="polite" className="shrink-0 font-headline text-2xl font-bold tabular-nums">{text.replace(/-/g, "−") || "0"}</output></div>
    <div className="grid grid-cols-4 gap-1.5">{KEYS.map((key) => <button key={key} type="button" data-pad-key aria-label={NAMES[key]} onClick={() => onKey(key)}
      className={cn("flex h-11 touch-manipulation items-center justify-center rounded-md bg-muted font-headline text-xl font-bold tabular-nums active:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring", !/^\d$/.test(key) && "bg-secondary text-lg text-primary")}>{FACES[key] ?? key}</button>)}</div>
    <div className="mt-2 grid grid-cols-2 gap-1.5"><Button type="button" data-pad-key variant="outline" onClick={onClose}>Done</Button><Button type="button" data-pad-key onClick={onNext}>Next<ArrowRight aria-hidden /></Button></div>
  </div>;
}

/** Changes what is typed. `fresh` means the box was just opened, so a digit replaces what was there. */
export function pressKey(text: string, key: PadKey, fresh: boolean, value: number): string {
  if (/^\d$/.test(key) || key === ".") return fresh ? key : `${text}${key}`.slice(0, 24);
  if (key === "back") return fresh ? "" : text.slice(0, -1);
  if (key === "plus") return /\d$/.test(text) ? `${text}+` : text;
  if (key === "sign") return text.replace(/([+-]?)([\d.]*)$/, (_, sign: string, digits: string) => sign === "-" ? (text.length > digits.length + 1 ? `+${digits}` : digits) : `-${digits}`);
  return String(value + Number(key));
}
