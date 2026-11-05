import type { AsOf } from '@shared/database/bitemporal';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/fundOverviewRepository';
import { daysBehind, fundTotal, type ClassPosition } from '../utils/fundSummary';

/** A fonte cuja carteira é a do administrador (oficial). */
const OFFICIAL_SOURCES = ['xml_anbima'];

const matches = (fund: repository.FundRow, search: string | undefined): boolean => {
  if (!search) return true;
  const term = search.toLowerCase();
  const digits = search.replace(/\D/g, '');
  return (
    fund.name.toLowerCase().includes(term) || (digits.length >= 3 && fund.cnpj.includes(digits))
  );
};

async function overview(rows: repository.FundRow[], date: string, asOf: AsOf) {
  const classIds = rows.flatMap((fund) => fund.classes.map((c) => c.id));
  const [latest, official, books] = await Promise.all([
    repository.latestPositions(classIds, date, asOf.knownAt),
    repository.latestPositions(classIds, date, asOf.knownAt, OFFICIAL_SOURCES),
    repository.books(classIds, date),
  ]);
  return rows.map((fund) => {
    // Classe encerrada sem carteira não pesa no total; a que ainda existe pesa.
    const classes = fund.classes
      .filter((c) => !c.closed || latest.has(c.id))
      .map((c) => {
        const position = latest.get(c.id) ?? null;
        return {
          ...c,
          latest: position,
          daysBehind: position ? daysBehind(position.date, date) : null,
          official: official.get(c.id) ?? null,
          book: books.get(c.id) ?? null,
        };
      });
    return {
      ...fund,
      classes,
      total: fundTotal(classes.filter((c) => !c.closed).map((c) => c.latest)),
    };
  });
}

export const fundOverviewService = {
  async list(params: { date: string; asOf: AsOf; search?: string }) {
    const rows = (await repository.funds(params.asOf)).filter((f) => matches(f, params.search));
    return overview(rows, params.date, params.asOf);
  },

  /** Um fundo, com as últimas carteiras de cada classe (o histórico curto). */
  async detail(params: { fundId: string; date: string; asOf: AsOf; history: number }) {
    const [fund] = await overview(
      await repository.funds(params.asOf, params.fundId),
      params.date,
      params.asOf,
    );
    if (!fund) {
      throw new AppError('Fundo não encontrado nesta data.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    const history = new Map<string, ClassPosition[]>();
    for (const c of fund.classes) {
      history.set(
        c.id,
        await repository.recentPositions(c.id, params.date, params.asOf.knownAt, params.history),
      );
    }
    return { fund, history };
  },
};
