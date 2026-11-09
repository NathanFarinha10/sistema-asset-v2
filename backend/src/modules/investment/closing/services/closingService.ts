import * as repository from '../repositories/closingRepository';
import { buildClosing, type DayPosition } from '../utils/closing';

/**
 * O Dia da operação (Dashboard Geral; Backoffice › Fechamento do dia): o fechamento por classe,
 * a cota oficial contra a gerencial e as liquidações do dia.
 */
export const closingService = {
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

    return {
      closing,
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
