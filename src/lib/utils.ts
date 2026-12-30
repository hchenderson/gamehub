import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** The message to show for a failed save. Production hides server messages, so those use the fallback. */
export function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error && !/Server Components render|unexpected response|Minified React error/i.test(caught.message) ? caught.message : fallback;
}
