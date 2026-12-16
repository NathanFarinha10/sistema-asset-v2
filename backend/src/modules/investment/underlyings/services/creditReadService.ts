import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import {
  fundAllowed,
  FUND_OUT_OF_SCOPE_MESSAGE,
  type ManagerScope,
} from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as assessments from '../repositories/creditAssessmentRepository';
import * as decisions from '../repositories/creditDecisionRepository';
import * as repository from '../repositories/creditRepository';
import { absentInstrumentIds, openPendenciesOf } from '../repositories/servicerRepository';
import type { CreditAssessmentItem } from '../utils/creditAssessment';
import { delinquencyByVehicle } from '../utils/creditSeries';
import {
  detailOfCredit,
  fundIdOfCredit,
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

/**
 * A CCI é do fundo do seu veículo. Quem não vê todas as gestoras só alcança a CCI de um fundo da
 * sua gestora: a sem veículo, ou de veículo sem fundo, não tem gestora conhecida e é só de quem vê todas.
 */
async function assertCreditFund(scope: ManagerScope, fundId: string | null): Promise<void> {
  if (scope.all) return;
  if (fundId === null) {
    throw new AppError(FUND_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
  }
  await assertFundsInScope(scope, [fundId]);
}

export const creditReadService = {
  /** Confere que a CCI está no escopo; a que não existe passa (a rota responde 404). */
  async assertCreditInScope(id: string, scope: ManagerScope): Promise<void> {
    if (scope.all) return;
    const knownAt = new Date();
    const [row, vehicles] = await Promise.all([
      repository.creditById(id, knownAt),
      repository.vehiclesAt(knownAt),
    ]);
    if (!row) return;
    await assertCreditFund(scope, fundIdOfCredit(row, vehicles));
  },

  async list(
    knownAt: Date,
    now = today(),
    scope?: ManagerScope,
  ): Promise<{
    items: (CreditSummary & {
      assessment: CreditAssessmentItem | null;
      unconfirmed: boolean;
    })[];
    totals: CreditTotals;
    run: AssessmentMeta | null;
  }> {
    const [allRows, vehicles, latest, absent] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
      latestAssessments(),
      absentInstrumentIds(),
    ]);
    const allowed = scope ? await fundIdsInScope(scope) : null;
    const rows = allRows.filter((row) => fundAllowed(allowed, fundIdOfCredit(row, vehicles)));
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
    scope?: ManagerScope,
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
    if (scope) await assertCreditFund(scope, fundIdOfCredit(row, vehicles));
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
  async series(knownAt: Date, scope?: ManagerScope) {
    const facts = await repository.seriesFacts(knownAt);
    if (!scope) return delinquencyByVehicle(facts);
    // A série traz o veículo pelo nome: ficam os fatos dos veículos dos fundos que o escopo alcança.
    const [allowed, vehicles] = await Promise.all([
      fundIdsInScope(scope),
      repository.vehiclesAt(knownAt),
    ]);
    const names = new Set(
      [...vehicles.values()].filter((v) => fundAllowed(allowed, v.fundId)).map((v) => v.name),
    );
    return delinquencyByVehicle(
      allowed === null ? facts : facts.filter((f) => f.vehicle !== null && names.has(f.vehicle)),
    );
  },
};
