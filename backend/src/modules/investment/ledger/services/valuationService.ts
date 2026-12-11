import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as ledger from '../repositories/ledgerRepository';
import * as repository from '../repositories/valuationRepository';
import { bookAt, valueBook } from '../utils/positionEngine';
import { checkQuota, choosePrices, PRICING_METHOD_VERSION, PRICING_POLICY } from '../utils/pricing';

export const VALUATION_TRIGGERS = ['sob_demanda', 'boleta', 'estorno', 'preco', 'rotina'] as const;
export type ValuationTrigger = (typeof VALUATION_TRIGGERS)[number];

/**
 * A cota gerencial de um dia (motores de posição e de preço, ADR 0008): o livro "vigente no
 * dia, como sabíamos em `knownAt`", avaliado pela hierarquia de preços e comparado com a cota
 * do administrador. Cada execução é gravada; a tela lê a mais recente.
 */
export const valuationService = {
  async run(input: {
    classId: string;
    date: string;
    knownAt: Date;
    trigger: ValuationTrigger;
    userId: string | null;
  }) {
    const cutoff = await ledger.findCutoff(input.classId);
    if (!cutoff) {
      throw new AppError(
        'O saldo inicial desta classe ainda não foi carregado: sem ele não há posição para calcular a cota.',
        404,
        { code: 'LIVRO_NAO_ABERTO' },
      );
    }
    const cutoffDate = cutoff.cutoffDate.toISOString().slice(0, 10);
    if (input.date < cutoffDate) {
      throw new AppError(
        `Antes do corte (${cutoffDate}) a carteira é a da reconstrução, não a do livro.`,
        400,
        { code: 'ANTES_DO_CORTE' },
      );
    }
    if (input.date > dayInSaoPaulo(new Date())) {
      throw new AppError('Não se calcula cota de dia futuro.', 400, { code: 'DATA_FUTURA' });
    }

    const entries = await ledger.entriesOf(input.classId);
    const book = bookAt(entries, input.date, input.knownAt);
    const ids = [...book.holdings.keys()];
    const [observations, house, official] = await Promise.all([
      repository.priceObservations(input.classId, input.date, input.knownAt),
      repository.houseFundInstruments(ids),
      repository.officialQuota(
        input.classId,
        input.date,
        input.knownAt,
        PRICING_POLICY.officialSources,
      ),
    ]);
    const prices = choosePrices(
      observations,
      ids.map((instrumentId) => ({ instrumentId, houseFund: house.has(instrumentId) })),
      input.date,
    );
    const valuation = valueBook(book, prices);
    const stalePrices = [...prices.values()].filter((p) => p.stale).length;
    const check = checkQuota(valuation, stalePrices, official);
    const known = entries.filter((e) => e.recordedAt <= input.knownAt);
    const lastEntryAt = known.length
      ? new Date(Math.max(...known.map((e) => e.recordedAt.getTime())))
      : null;

    return repository.saveValuation({
      fundId: cutoff.fundId,
      classId: input.classId,
      valuationDate: new Date(`${input.date}T00:00:00.000Z`),
      knownAt: input.knownAt,
      trigger: input.trigger,
      positionVersion: valuation.methodVersion,
      pricingVersion: PRICING_METHOD_VERSION,
      pricingPolicy: PRICING_POLICY,
      entryCount: book.entryCount,
      lastEntryAt,
      lines: valuation.lines.map((line) => {
        const price = prices.get(line.instrumentId);
        return {
          instrumento_id: line.instrumentId,
          quantidade: line.quantity,
          custo: book.holdings.get(line.instrumentId)?.cost ?? 0,
          preco: line.price,
          fonte: line.priceSource,
          data_preco: line.priceDate,
          referencia: price?.ref ?? null,
          dias: price?.ageDays ?? null,
          antigo: price?.stale ?? false,
          fundo_da_casa: house.has(line.instrumentId),
          valor: line.marketValue,
        };
      }),
      assets: valuation.assets,
      cash: valuation.cash,
      receivables: valuation.receivables,
      payables: valuation.payables,
      netAssets: valuation.netAssets,
      quotas: valuation.quotas,
      quotaValue: valuation.quotaValue,
      missingPrices: valuation.missingPrices.length,
      stalePrices,
      status: check.status,
      officialSource: official?.source ?? null,
      officialPositionId: official?.ref ?? null,
      officialQuotaValue: official?.quotaValue ?? null,
      officialNetAssets: official?.netAssets ?? null,
      differenceBps: check.differenceBps,
      netAssetsDifference: check.netAssetsDifference,
      runBy: input.userId,
    });
  },

  /** A execução que vale no dia, os nomes dos ativos e se algo mudou depois dela. */
  async latest(classId: string, date: string) {
    const row = await repository.latestValuation(classId, date);
    if (!row) return null;
    const lines = row.lines as { instrumento_id: string }[];
    const [names, changes] = await Promise.all([
      ledger.instrumentNames(lines.map((line) => line.instrumento_id)),
      repository.changesSince(classId, date, row.runAt),
    ]);
    return { row, names, changes };
  },

  series: (classId: string, limit = 60) => repository.valuationSeries(classId, limit),
};
