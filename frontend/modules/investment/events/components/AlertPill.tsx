import type { ReactNode } from 'react';

/** Pílula terracota: alerta que pede olhar, nunca erro (vermelho é só erro e exclusão). */
export function AlertPill({ children }: { children: ReactNode }) {
  return (
    <span className="tnum inline-flex items-center rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue">
      {children}
    </span>
  );
}
