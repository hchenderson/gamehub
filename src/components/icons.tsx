import type { SVGProps } from "react";

/** A die showing five, drawn in the table green and gold. */
export function AppLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <rect x="2" y="2" width="28" height="28" rx="7" fill="hsl(var(--gold))" />
      {[[10, 10], [22, 10], [16, 16], [10, 22], [22, 22]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.7" fill="#133023" />)}
    </svg>
  );
}
