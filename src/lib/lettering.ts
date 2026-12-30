/** The styles a game's name can be printed in. `scale` evens out how wide each typeface runs. */
export const LETTERINGS = [
  { id: "bold", label: "Bold", font: "var(--font-headline)", weight: 800, scale: 1 },
  { id: "classic", label: "Classic", font: "var(--font-box-classic)", weight: 800, scale: 0.98 },
  { id: "tall", label: "Tall", font: "var(--font-box-tall)", weight: 400, scale: 1.3 },
  { id: "playful", label: "Playful", font: "var(--font-box-playful)", weight: 400, scale: 0.94 },
  { id: "handwritten", label: "Handwritten", font: "var(--font-box-handwritten)", weight: 400, scale: 1.18 },
  { id: "fantasy", label: "Fantasy", font: "var(--font-box-fantasy)", weight: 400, scale: 1.16 },
  { id: "western", label: "Western", font: "var(--font-box-western)", weight: 400, scale: 0.84 },
  { id: "space", label: "Space", font: "var(--font-box-space)", weight: 800, scale: 0.78 },
  { id: "typewriter", label: "Typewriter", font: "var(--font-box-typewriter)", weight: 400, scale: 0.92 },
] as const;

export type Lettering = (typeof LETTERINGS)[number]["id"];
export const LETTERING_IDS = LETTERINGS.map((entry) => entry.id) as [Lettering, ...Lettering[]];

/** Games saved before lettering existed, or with a style we no longer have, use the standard one. */
export function toLettering(value: unknown): Lettering {
  return LETTERINGS.find((entry) => entry.id === value)?.id ?? "bold";
}

export function letteringStyle(value: unknown) {
  const { font, weight, scale } = LETTERINGS.find((entry) => entry.id === value) ?? LETTERINGS[0];
  return { fontFamily: `${font}, var(--font-headline), sans-serif`, fontWeight: weight, scale };
}
