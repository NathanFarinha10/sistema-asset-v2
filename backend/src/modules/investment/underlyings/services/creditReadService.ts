import { AppError } from '@shared/errors';

import * as repository from '../repositories/creditRepository';
import {
  detailOfCredit,
  summarizeCredit,
  totalsOf,
  type CreditDetail,
  type CreditSummary,
  type CreditTotals,
} from '../utils/creditView';

/**
 * A leitura dos lastros de crédito (CCI): a lista e a ficha de uma CCI, como o sistema as conhecia
 * em `knownAt` (ADR 0004). Só lê o que está gravado; rating, provisão e LTV vêm do motor.
 */

const today = () => new Date().toISOString().slice(0, 10);

export const creditReadService = {
  async list(
    knownAt: Date,
    now = today(),
  ): Promise<{ items: CreditSummary[]; totals: CreditTotals }> {
    const [rows, vehicles] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
    ]);
    const items = rows
      .map((row) => summarizeCredit(row, vehicles, now))
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    return { items, totals: totalsOf(items) };
  },

  async detail(
    id: string,
    knownAt: Date,
    now = today(),
  ): Promise<{
    credit: CreditDetail;
    history: Awaited<ReturnType<typeof repository.factHistory>>;
    corrections: { field: string; value: string | number; reason: string | null; source: string }[];
  }> {
    const [row, vehicles] = await Promise.all([
      repository.creditById(id, knownAt),
      repository.vehiclesAt(knownAt),
    ]);
    if (!row) {
      throw new AppError('Lastro de crédito não encontrado.', 404, {
        code: 'LASTRO_NAO_ENCONTRADO',
      });
    }
    return {
      credit: detailOfCredit(row, vehicles, now),
      history: await repository.factHistory(id),
      corrections: row.corrections.map((c) => ({
        field: c.field,
        value: c.value,
        reason: c.reason,
        source: c.source,
      })),
    };
  },
};
