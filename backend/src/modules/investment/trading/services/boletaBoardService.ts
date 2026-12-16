import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';

import * as repository from '../repositories/tradingRepository';
import {
  BOARD_KINDS,
  boardSummary,
  boletaAmounts,
  linkState,
  settlementState,
  type BoardKind,
} from '../utils/boletaBoard';

const iso = (date: Date): string => date.toISOString().slice(0, 10);

/** Dias corridos para trás: o período que a tela abre. */
const DEFAULT_WINDOW_DAYS = 30;

const shift = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * O quadro de boletas (Gestão › Trading › Boletas): as compras e vendas registradas, de todos os
 * fundos, com a liquidação e a operação da esteira de cada boleta. Só leitura: a operação liga a
 * boleta na conferência.
 */
export const boletaBoardService = {
  async board(
    filter: { from?: string; to?: string; fundId?: string; link?: string },
    now: Date,
    scope?: ManagerScope,
  ) {
    if (scope && filter.fundId) await assertFundsInScope(scope, [filter.fundId]);
    const allowed = scope && !filter.fundId ? await fundIdsInScope(scope) : null;
    const today = dayInSaoPaulo(now);
    const to = filter.to ?? today;
    const from = filter.from ?? shift(to, -DEFAULT_WINDOW_DAYS);
    const { rows, truncated } = await repository.listBoletas({
      from,
      to,
      fundId: filter.fundId,
      fundIds: allowed ? [...allowed] : undefined,
      kinds: [...BOARD_KINDS],
    });

    const items = rows.map((row) => {
      const kind = row.kind as BoardKind;
      const operation = row.booking?.operation ?? null;
      const settlementDate = iso(row.settlementDate ?? row.tradeDate);
      const link = linkState({
        cancelled: row.status === 'cancelada',
        operationId: operation?.id ?? null,
      });
      const instrument = row.instrument;
      return {
        row,
        kind,
        link,
        settlement: settlementState(settlementDate, today),
        settlementDate,
        operation,
        instrument,
        ...boletaAmounts({
          kind,
          quantity: Number(row.quantity),
          unitPrice: Number(row.unitPrice),
          costs: Number(row.costs),
        }),
      };
    });

    const shown = filter.link ? items.filter((item) => item.link === filter.link) : items;
    return {
      from,
      to,
      today,
      truncated,
      summary: boardSummary(items),
      items: shown,
    };
  },
};
