"use client";

import { useSyncExternalStore } from "react";

const styles: Record<"long" | "short", Intl.DateTimeFormatOptions> = {
  long: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
  short: { month: "short", day: "numeric", year: "numeric" },
};
const subscribe = () => () => undefined;

/** Shows a date in the reader's own time zone without a hydration mismatch. */
export function PlayDate({ iso, variant = "short" }: { iso: string; variant?: "long" | "short" }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(iso).toLocaleDateString("en-US", styles[variant]),
    () => new Date(iso).toLocaleDateString("en-US", { ...styles[variant], timeZone: "UTC" }),
  );
  return <time dateTime={iso}>{text}</time>;
}
