import type { ReactNode } from 'react';

import { formatPercent } from '@/shared/utils/format';

/**
 * Uma variação com o percentual pequeno depois do número, na mesma linha (nulo some). É função
 * e não componente para o texto ficar visível à tabela, que pinta o negativo de vermelho.
 */
export function deltaCell(amount: string | null, pct: number | null): ReactNode {
  if (amount === null) return '—';
  return (
    <span className="inline-flex items-baseline justify-end gap-1.5 whitespace-nowrap">
      <span>{amount}</span>
      {pct === null ? null : (
        <span className="text-[11px] opacity-70">{formatPercent(pct / 100, 2, true)}</span>
      )}
    </span>
  );
}
