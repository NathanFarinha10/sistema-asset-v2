import { addDays } from '@shared/domain/liquidity/cashProjection';

import * as repository from '../repositories/closingRepository';
import { groupMaturities } from '../utils/upcoming';
import { buildClosing, type DayPosition } from '../utils/closing';
import { controlsSummary, controlState, sortFundControls } from '../utils/controls';

/**
 * O Dia da operação (Dashboard Geral; Backoffice › Fechamento do dia): o fechamento por classe,
 * a cota oficial contra a gerencial e as liquidações do dia.
 */
export const closingService = {
  /** Os eventos agendados dos fundos e dos ativos entre a data e `days` dias depois. */
  async upcoming(date: string, days: number) {
    const to = addDays(date, days);
    const [agenda, lines, payments] = await Promise.all([
      repository.fundAgenda(to),
      repository.maturities(date, date, to),
      repository.assetEventPayments(date, to),
    ]);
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

  async day(date: string) {
    const [seen, ofDay, lastSystemDate, books, settlements] = await Promise.all([
      repository.knownClasses(date),
      repository.positionsOfDay(date),
      repository.lastSystemDate(),
      repository.books(date),
      repository.settlements(date),
    ]);
    const { funds, classes, closedOn } = await repository.names(
      [...new Set(seen.map((k) => k.fundId))],
      seen.map((k) => k.classId),
    );
    // A classe encerrada no cadastro até a data não espera carteira.
    const known = seen.filter((k) => {
      const closed = closedOn.get(k.classId);
      return !closed || closed > date;
    });

    // Com livro, fecha quando a cota gerencial do dia confere com a oficial; sem livro, quando
    // a carteira conciliou (o sistema anterior pedia a conferência do analista).
    const dayPositions: DayPosition[] = ofDay.map((p) => ({
      classId: p.classId,
      positionId: p.id,
      netAssets: p.netAssets,
      reconciled: p.reconciled,
      validated: books.withBook.has(p.classId)
        ? books.valuations.get(p.classId)?.status === 'oficial'
        : true,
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
      books: [...books.withBook.entries()].map(([classId, cutoffDate]) => ({
        classId,
        cutoffDate,
        ...nameOf(classId),
        valuation: books.valuations.get(classId) ?? null,
        officialQuota: positionByClass.get(classId)?.quotaValue ?? null,
      })),
      settlements: settlements.map((s) => ({ ...s, ...nameOf(s.classId) })),
    };
  },
};
