"use client";

import { useSyncExternalStore } from "react";

type Variant = "long" | "short" | "month" | "day" | "time";

const styles: Record<Variant, Intl.DateTimeFormatOptions> = {
  long: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
  short: { month: "short", day: "numeric", year: "numeric" },
  month: { month: "short" },
  day: { day: "numeric" },
  time: { weekday: "long", hour: "numeric", minute: "2-digit" },
};
const subscribe = () => () => undefined;

/** Shows a date in the reader's own time zone without a hydration mismatch. */
export function PlayDate({ iso, variant = "short" }: { iso: string; variant?: Variant }) {
  const text = useSyncExternalStore(
    subscribe,
    () => new Date(iso).toLocaleString("en-US", styles[variant]),
    () => new Date(iso).toLocaleString("en-US", { ...styles[variant], timeZone: "UTC" }),
  );
  return <time dateTime={iso}>{text}</time>;
}
