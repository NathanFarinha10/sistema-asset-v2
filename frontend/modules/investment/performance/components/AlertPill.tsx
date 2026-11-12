import type { ReactNode } from 'react';

/** Pílula terracota: alerta que pede olhar, nunca erro (vermelho é só erro e exclusão). */
export function AlertPill({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="tnum inline-flex items-center rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue"
    >
      {children}
    </span>
  );
}

/** Pílula dourada: o benchmark é um substituto até haver um cadastrado. */
export function ProvisionalPill() {
  return (
    <span
      title="Nenhum benchmark cadastrado para a classe: a comparação usa o CDI."
      className="inline-flex items-center rounded-full bg-gold-subdued px-2 py-0.5 text-caption whitespace-nowrap text-gold-ink"
    >
      provisório
    </span>
  );
}
