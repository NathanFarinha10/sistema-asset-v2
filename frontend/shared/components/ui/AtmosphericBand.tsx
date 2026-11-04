import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export interface AtmosphericBandProps {
  children?: ReactNode;
  className?: string;
}

/**
 * Faixa atmosférica: o gradient mesh da Stripe nas cores da casa (DESIGN.md › Elevação 4).
 * Só no login e no topo do Dashboard Geral, nunca atrás de dado. No máximo 240px de altura.
 */
export function AtmosphericBand({ children, className }: AtmosphericBandProps) {
  return (
    <div
      className={cn(
        'relative isolate max-h-60 overflow-hidden rounded-lg bg-brand-dark text-on-primary dark:text-ink',
        className
      )}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 -z-10 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 1200 240"
      >
        <defs>
          <filter id="atmospheric-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="60" />
          </filter>
        </defs>
        <g filter="url(#atmospheric-blur)">
          <ellipse cx="180" cy="60" rx="320" ry="160" fill="var(--color-asset)" />
          <ellipse cx="620" cy="200" rx="360" ry="140" fill="var(--color-wealth)" opacity="0.8" />
          <ellipse cx="1040" cy="40" rx="260" ry="120" fill="var(--color-sunset)" opacity="0.55" />
          <ellipse cx="1150" cy="220" rx="180" ry="90" fill="var(--color-gold)" opacity="0.6" />
        </g>
      </svg>
      <div className="relative px-8 py-8">{children}</div>
    </div>
  );
}
