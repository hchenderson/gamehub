import type { SVGProps } from 'react';

export function AppLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path
        d="M12 2l4.24 4.24-1.41 1.41-2.83-2.83-2.83 2.83-1.41-1.41L12 2z"
        fill="hsl(var(--primary))"
      />
      <path
        d="M2 12l4.24-4.24 1.41 1.41-2.83 2.83 2.83 2.83-1.41 1.41L2 12z"
        fill="hsl(var(--primary))"
      />
      <path
        d="M22 12l-4.24 4.24-1.41-1.41 2.83-2.83-2.83-2.83 1.41-1.41L22 12z"
        fill="hsl(var(--primary))"
      />
      <path
        d="M12 22l-4.24-4.24 1.41-1.41 2.83 2.83 2.83-2.83 1.41 1.41L12 22z"
        fill="hsl(var(--primary))"
      />
      <circle cx="12" cy="12" r="3" fill="hsl(var(--accent))" />
    </svg>
  );
}
