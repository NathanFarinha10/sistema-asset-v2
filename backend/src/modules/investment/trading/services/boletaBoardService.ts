import { dayInSaoPaulo } from '@shared/domain/calendar';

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
 * O quadro de boletas (Operação › Trading › Boletas): o que foi executado nos livros, de todos os
 * fundos, com a liquidação e a operação da esteira de cada boleta. Só leitura: a boleta nasce no
 * livro e a operação a liga na conferência.
 */
export const boletaBoardService = {
  async board(filter: { from?: string; to?: string; fundId?: string; link?: string }, now: Date) {
    const today = dayInSaoPaulo(now);
    const to = filter.to ?? today;
    const from = filter.from ?? shift(to, -DEFAULT_WINDOW_DAYS);
    const { rows, truncated } = await repository.listBoletas({
      from,
      to,
      fundId: filter.fundId,
      kinds: [...BOARD_KINDS],
    });

    const items = rows.map((row) => {
      const kind = row.kind as BoardKind;
      const legs = row.legs.map((leg) => ({
        account: leg.account,
        quantity: leg.quantity === null ? null : Number(leg.quantity),
        amount: Number(leg.amount),
      }));
      const operation = row.tradeBooking?.operation ?? null;
      const settlementDate = iso(row.settlementDate ?? row.tradeDate);
      const link = linkState({
        kind,
        reversed: row.reversedBy !== null,
        operationId: operation?.id ?? null,
      });
      const instrument = row.legs.find((leg) => leg.instrument)?.instrument ?? null;
      return {
        row,
        kind,
        link,
        settlement: settlementState(settlementDate, today),
        settlementDate,
        operation,
        instrument,
        ...boletaAmounts(legs),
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
