/** Turns the free-text box color people type ("Dark blue", "teal") into a printable cover. */
const NAMED: Array<[RegExp, string]> = [
  [/\b(dark|navy|midnight)\s*blue\b|\bnavy\b/, "#1d3461"],
  [/\b(light|sky|pale)\s*blue\b/, "#7fb2d6"],
  [/\b(dark|forest)\s*green\b/, "#1f4a35"],
  [/\b(light|lime|pale)\s*green\b|\blime\b/, "#8fb84e"],
  [/\b(dark|deep)\s*red\b|\bmaroon\b|\bburgundy\b/, "#6e1f2a"],
  [/\bteal\b|\bturquoise\b|\bcyan\b/, "#1f7f82"],
  [/\bblue\b/, "#2b62a8"],
  [/\bgreen\b/, "#37784a"],
  [/\bred\b/, "#b8392f"],
  [/\borange\b/, "#d9742b"],
  [/\byellow\b|\bgold\b|\bmustard\b/, "#e4b233"],
  [/\bpurple\b|\bviolet\b/, "#5d437f"],
  [/\bpink\b|\bmagenta\b/, "#c65a86"],
  [/\bbrown\b/, "#6d4a31"],
  [/\btan\b|\bbeige\b|\bcream\b/, "#d3bd94"],
  [/\bblack\b/, "#23262a"],
  [/\bgr[ae]y\b|\bsilver\b/, "#7b858a"],
  [/\bwhite\b|\bivory\b/, "#eceee8"],
];
const FALLBACK = ["#2b62a8", "#b8392f", "#37784a", "#5d437f", "#d9742b", "#1f7f82", "#6d4a31", "#c65a86"];

export function stableIndex(value: string, size: number) {
  let hash = 2166136261;
  for (const character of value) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) % size;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function boxColors(boxColor: string, name: string) {
  const text = boxColor.trim().toLowerCase();
  const background = /^#[0-9a-f]{6}$/.test(text)
    ? text
    : NAMED.find(([pattern]) => pattern.test(text))?.[1] ?? FALLBACK[stableIndex(name, FALLBACK.length)]!;
  const light = luminance(background);
  // Pick whichever ink has the stronger contrast against the box.
  const ink = 1.05 / (light + 0.05) >= (light + 0.05) / 0.06 ? "#ffffff" : "#17231d";
  return { background, ink };
}
