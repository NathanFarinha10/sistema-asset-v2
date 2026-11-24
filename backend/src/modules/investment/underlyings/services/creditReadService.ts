import { AppError } from '@shared/errors';

import * as assessments from '../repositories/creditAssessmentRepository';
import * as decisions from '../repositories/creditDecisionRepository';
import * as repository from '../repositories/creditRepository';
import { absentInstrumentIds, openPendenciesOf } from '../repositories/servicerRepository';
import type { CreditAssessmentItem } from '../utils/creditAssessment';
import { delinquencyByVehicle } from '../utils/creditSeries';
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
 * em `knownAt` (ADR 0004). Os fatos vêm do que está gravado; rating e provisão vêm da execução mais
 * recente do motor (a tela lê resultado e nunca refaz a conta, ADR 0008).
 */

const today = () => new Date().toISOString().slice(0, 10);

/** De qual execução vêm o rating e a provisão exibidos. */
export interface AssessmentMeta {
  runId: string;
  referenceDate: string;
  createdAt: string;
  methodologyLabel: string;
  /** Os fatos mudaram depois da execução? O hash das entradas diria; aqui só se informa quando foi. */
  inputsHash: string;
}

export interface CreditAssessmentView {
  run: AssessmentMeta;
  item: CreditAssessmentItem;
}

async function latestAssessments() {
  const run = await assessments.latestRun();
  if (!run) return { meta: null, items: new Map<string, CreditAssessmentItem>() };
  return {
    meta: {
      runId: run.id,
      referenceDate: run.referenceDate,
      createdAt: run.createdAt,
      methodologyLabel: run.methodologyLabel,
      inputsHash: run.inputsHash,
    } satisfies AssessmentMeta,
    items: new Map(run.results.map((item) => [item.instrumentId, item])),
  };
}

export const creditReadService = {
  async list(
    knownAt: Date,
    now = today(),
  ): Promise<{
    items: (CreditSummary & {
      assessment: CreditAssessmentItem | null;
      unconfirmed: boolean;
    })[];
    totals: CreditTotals;
    run: AssessmentMeta | null;
  }> {
    const [rows, vehicles, latest, absent] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
      latestAssessments(),
      absentInstrumentIds(),
    ]);
    const items = rows
      .map((row) => ({
        ...summarizeCredit(row, vehicles, now),
        assessment: latest.items.get(row.instrumentId) ?? null,
        unconfirmed: absent.has(row.instrumentId),
      }))
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    return { items, totals: totalsOf(items), run: latest.meta };
  },

  async detail(
    id: string,
    knownAt: Date,
    now = today(),
  ): Promise<{
    credit: CreditDetail;
    history: Awaited<ReturnType<typeof repository.factHistory>>;
    corrections: { field: string; value: string | number; reason: string | null; source: string }[];
    assessment: CreditAssessmentView | null;
    unconfirmed: boolean;
    pendencies: Awaited<ReturnType<typeof openPendenciesOf>>;
    analysisHistory: Awaited<ReturnType<typeof decisions.analysisHistory>>;
  }> {
    const [row, vehicles, latest, absent, pendencies, analysisHistory] = await Promise.all([
      repository.creditById(id, knownAt),
      repository.vehiclesAt(knownAt),
      latestAssessments(),
      absentInstrumentIds(),
      openPendenciesOf(id),
      decisions.analysisHistory(id),
    ]);
    if (!row) {
      throw new AppError('Lastro de crédito não encontrado.', 404, {
        code: 'LASTRO_NAO_ENCONTRADO',
      });
    }
    const item = latest.items.get(id);
    return {
      credit: detailOfCredit(row, vehicles, now),
      history: await repository.factHistory(id),
      corrections: row.corrections.map((c) => ({
        field: c.field,
        value: c.value,
        reason: c.reason,
        source: c.source,
      })),
      assessment: latest.meta && item ? { run: latest.meta, item } : null,
      unconfirmed: absent.has(id),
      pendencies,
      analysisHistory,
    };
  },

  /** A série mensal de inadimplência por faixa, por veículo e da carteira, a partir dos fatos. */
  async series(knownAt: Date) {
    return delinquencyByVehicle(await repository.seriesFacts(knownAt));
  },
};
