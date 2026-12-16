import { fundIdsInScope } from '@shared/database/managerScope';
import { addDays } from '@shared/domain/liquidity/cashProjection';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';

import * as repository from '../repositories/closingRepository';
import { groupMaturities } from '../utils/upcoming';
import { buildClosing, type DayPosition } from '../utils/closing';
import { controlsSummary, controlState, sortFundControls } from '../utils/controls';

/**
 * O Dia da operação (Dashboard Geral; Backoffice › Fechamento do dia): o fechamento por subclasse,
 * os controles de cada fundo e as liquidações do dia (boletas).
 */
export const closingService = {
  /**
   * Os eventos agendados dos fundos e dos ativos entre a data e `days` dias depois. Escopo por
   * gestora: a agenda e os vencimentos são só dos fundos da pessoa. Os pagamentos de eventos de
   * ativo são do cadastro do ativo (dado mestre, sem fundo) e seguem abertos.
   */
  async upcoming(date: string, days: number, scope: ManagerScope) {
    const to = addDays(date, days);
    const [allAgenda, allLines, payments, allowed] = await Promise.all([
      repository.fundAgenda(to),
      repository.maturities(date, date, to),
      repository.assetEventPayments(date, to),
      fundIdsInScope(scope),
    ]);
    const agenda = filterByFund(allAgenda, allowed, (a) => a.fundId);
    const lines = filterByFund(allLines, allowed, (l) => l.fundId);
    const maturities = groupMaturities(lines);
    const fundIds = [...new Set([...agenda.map((a) => a.fundId), ...lines.map((l) => l.fundId)])];
    const classIds = agenda.flatMap((a) => (a.classId ? [a.classId] : []));
    const [labels, instruments] = await Promise.all([
      repository.names(fundIds, classIds),
      repository.instrumentNames([
        ...maturities.flatMap((m) => (m.instrumentId ? [m.instrumentId] : [])),
        ...payments.map((p) => p.instrumentId),
      ]),
    ]);
    return { to, agenda, maturities, payments, labels, instruments };
  },

  /**
   * O fechamento do dia. Escopo por gestora: as subclasses, os controles, as liquidações e a data
   * do sistema são só dos fundos da pessoa; os totais (pendentes, PL recebido) somam só eles.
   */
  async day(date: string, scope: ManagerScope) {
    const allowed = await fundIdsInScope(scope);
    const [allSeen, allOfDay, lastSystemDate, allSettlements] = await Promise.all([
      repository.knownClasses(date),
      repository.positionsOfDay(date),
      repository.lastSystemDate(allowed),
      repository.settlements(date),
    ]);
    const seen = filterByFund(allSeen, allowed, (k) => k.fundId);
    const ofDay = filterByFund(allOfDay, allowed, (p) => p.fundId);
    const settlements = filterByFund(allSettlements, allowed, (s) => s.fundId);
    const { funds, classes, closedOn } = await repository.names(
      [...new Set(seen.map((k) => k.fundId))],
      seen.map((k) => k.classId),
    );
    // A subclasse encerrada no cadastro até a data não espera carteira.
    const known = seen.filter((k) => {
      const closed = closedOn.get(k.classId);
      return !closed || closed > date;
    });

    // Sem livro nem cota gerencial, a subclasse fecha quando a carteira do administrador conciliou.
    const dayPositions: DayPosition[] = ofDay.map((p) => ({
      classId: p.classId,
      positionId: p.id,
      netAssets: p.netAssets,
      reconciled: p.reconciled,
      validated: true,
    }));
    const closing = buildClosing(
      date,
      known.map((k) => ({
        fundId: k.fundId,
        fundName: funds.get(k.fundId) ?? k.fundId,
        classId: k.classId,
        className: classes.get(k.classId) ?? null,
      })),
      dayPositions,
      new Map(known.map((k) => [k.classId, k.lastDate])),
      lastSystemDate,
    );

    const positionByClass = new Map(ofDay.map((p) => [p.classId, p]));
    const nameOf = (classId: string) => {
      const k = known.find((x) => x.classId === classId);
      return {
        fundName: k ? (funds.get(k.fundId) ?? k.fundId) : classId,
        className: classes.get(classId) ?? null,
      };
    };

    // Os controles de cada fundo: rodaram sobre a carteira mais recente dele até a data?
    const fundIds = [...new Set(known.map((k) => k.fundId))];
    const runs = await repository.controlRuns(fundIds);
    const controls = sortFundControls(
      fundIds.map((fundId) => {
        const latest =
          known
            .filter((k) => k.fundId === fundId)
            .map((k) => k.lastDate)
            .sort()
            .pop() ?? null;
        const liquidity = runs.liquidity.get(fundId) ?? null;
        const breaches = runs.breaches.filter((b) => b.fundId === fundId);
        return {
          fundId,
          fundName: funds.get(fundId) ?? fundId,
          latestPortfolio: latest,
          states: [
            controlState('enquadramento', latest, runs.compliance.get(fundId) ?? null),
            controlState('liquidez', latest, liquidity),
            controlState('risco', latest, runs.risk.get(fundId) ?? null),
          ],
          openBreaches: breaches.reduce((s, b) => s + b.count, 0),
          blockingBreaches: breaches
            .filter((b) => b.severity === 'bloqueante')
            .reduce((s, b) => s + b.count, 0),
          underPressure: liquidity ? liquidity.underPressure : null,
        };
      }),
    );

    return {
      closing,
      controls,
      controlsSummary: controlsSummary(controls),
      positionByClass,
      settlements: settlements.map((s) => ({ ...s, ...nameOf(s.classId) })),
    };
  },
};
