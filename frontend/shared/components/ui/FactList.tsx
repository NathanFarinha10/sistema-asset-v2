import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '@/shared/utils/format';

export interface FactListProps {
  /** Pares rótulo → valor. Valor vazio aparece como "—". */
  items: [string, ReactNode][];
}

/** Ficha de leitura: rótulo à esquerda, valor à direita (painéis de cadastro). */
export function FactList({ items }: FactListProps) {
  return (
    <dl className="grid grid-cols-[fit-content(14rem)_1fr] items-baseline gap-x-6 gap-y-2 text-body-md">
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-ink-mute">{term}</dt>
          <dd className="text-ink">
            {value === null || value === undefined || value === '' ? EMPTY_VALUE : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Uma seção de painel lateral, com título e, à direita dele, as ações da seção. */
export function PanelSection({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      {actions ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-heading-md text-ink-heading">{title}</h3>
          {actions}
        </div>
      ) : (
        <h3 className="text-heading-md text-ink-heading">{title}</h3>
      )}
      {children}
    </section>
  );
}
