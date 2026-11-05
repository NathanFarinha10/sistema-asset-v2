import { AppError } from '@shared/errors';

import * as repository from '../repositories/assetRepository';
import { summarizeHoldings } from '../utils/holdings';

/** Sem acento e em minúsculas, para a busca achar "Imobiliário" digitando "imobiliario". */
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Operação › Ativos: o que os fundos têm, por ativo, a partir da última carteira de cada
 * classe até o dia. Filtra por mesa e por busca no nome.
 */
export const assetService = {
  async list(params: { date: string; knownAt: Date; desk?: string; search?: string }) {
    const { holdings, unmatched } = await repository.latestLines(params.date, params.knownAt);
    const summaries = summarizeHoldings(holdings);
    const info = await repository.instruments(summaries.map((s) => s.instrumentId));
    const term = params.search ? normalize(params.search) : null;
    // `?mesa=` é o slug da mesa cadastrada; o instrumento guarda a especialidade (até a fase 2).
    const desk = params.desk
      ? ((await repository.deskSpecialty(params.desk)) ?? params.desk)
      : null;
    const items = summaries
      .map((summary) => ({ summary, instrument: info.get(summary.instrumentId) ?? null }))
      .filter(({ instrument }) => !desk || instrument?.desk === desk)
      .filter(({ instrument }) => !term || normalize(instrument?.name ?? '').includes(term))
      .sort((a, b) => b.summary.marketValue - a.summary.marketValue);
    return { items, unmatched };
  },

  /** Um ativo: o cadastro de hoje e cada classe que o detém, com a carteira de onde veio. */
  async detail(params: { instrumentId: string; date: string; knownAt: Date }) {
    const info = await repository.instruments([params.instrumentId]);
    const instrument = info.get(params.instrumentId);
    if (!instrument) {
      throw new AppError('Ativo não encontrado no cadastro.', 404, {
        code: 'ATIVO_NAO_ENCONTRADO',
      });
    }
    const { holdings } = await repository.latestLines(
      params.date,
      params.knownAt,
      params.instrumentId,
    );
    const [summary] = summarizeHoldings(holdings);
    const names = await repository.fundAndClassNames(
      [...new Set(holdings.map((h) => h.fundId))],
      [...new Set(holdings.map((h) => h.classId))],
    );
    return {
      instrument,
      summary: summary ?? null,
      holders: holdings
        .map((h) => ({
          ...h,
          fundName: names.funds.get(h.fundId) ?? h.fundId,
          className: names.classes.get(h.classId) ?? null,
        }))
        .sort((a, b) => b.marketValue - a.marketValue),
    };
  },
};
