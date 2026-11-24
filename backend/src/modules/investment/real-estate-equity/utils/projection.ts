import { annualIrr } from './irr';

/**
 * A curva de caixa projetada do empreendimento e a consolidação de vários (pacote
 * real-estate-equity, regras 1.2, 1.4 e 1.8). Funções puras: o fluxo entra, o resultado sai.
 *
 * O fluxo que manda é o da planilha, mês a mês. "Antes" é o empreendimento por si; "após" é o
 * mesmo projeto depois do financiamento à produção. Os dois cenários são excludentes: o
 * financiamento CUSTA resultado (juros e encargos) e POUPA capital próprio (o pior mês cai).
 * Por isso a TIR alavancada pode ser maior mesmo com lucro menor.
 */

export const PROJECTION_METHOD_VERSION = '1.0.0';

/** Um mês do fluxo projetado; nulo é "a fonte não trouxe", nunca zero. */
export interface ProjectionRow {
  /** `AAAA-MM`. */
  month: string;
  beforeFinancing: number | null;
  afterFinancing: number | null;
}

export interface ProjectionPoint {
  month: string;
  beforeFinancing: number;
  afterFinancing: number;
  cumulativeBefore: number;
  cumulativeAfter: number;
}

export interface ProjectionSummary {
  months: number;
  start: string | null;
  end: string | null;
  /** O resultado do empreendimento ao fim da projeção. */
  totalBefore: number;
  totalAfter: number;
  /** Quanto o financiamento consumiu do resultado: juros, taxas e encargos. */
  financingCost: number;
  /** O pior ponto da curva acumulada: o capital que o projeto chega a exigir (positivo). */
  peakExposureBefore: number;
  peakExposureAfter: number;
  peakExposureMonthBefore: string | null;
  peakExposureMonthAfter: string | null;
  /** O mês em que o acumulado volta ao positivo para valer (payback). */
  breakevenMonthBefore: string | null;
  breakevenMonthAfter: string | null;
  /** TIR anual dos dois fluxos; nula onde não há troca de sinal ou o valor não se reporta. */
  irrBefore: number | null;
  irrAfter: number | null;
  /** Quanto o financiamento poupou de capital próprio no pior mês. */
  capitalSavedByFinancing: number;
}

export interface ProjectionView {
  points: ProjectionPoint[];
  summary: ProjectionSummary;
}

/**
 * Lê a curva de caixa projetada nas duas óticas.
 *
 * - **Exposição é negativa e parte de zero:** um projeto que nunca fica negativo não exige capital
 *   (sem pior mês, sem payback).
 * - **Payback é a volta ao positivo QUE FICOU:** a partir do pior ponto. Numa incorporação em fases
 *   o caixa volta ao positivo no fim da primeira torre e mergulha na obra da segunda; se a curva
 *   afunda de novo, o que parecia payback não era.
 * - **A TIR é calculada sobre o vetor denso de meses**, com zero nos meses ausentes.
 * - Mês sem nenhum dos dois lados é descartado; a ordem é a do calendário, não a de entrada.
 */
export function computeProjection(rows: readonly ProjectionRow[]): ProjectionView {
  const ordered = [...rows]
    .filter((r) => r.beforeFinancing !== null || r.afterFinancing !== null)
    .sort((a, b) => a.month.localeCompare(b.month));

  const points: ProjectionPoint[] = [];
  let cumulativeBefore = 0;
  let cumulativeAfter = 0;
  let minBefore = 0;
  let minAfter = 0;
  let minMonthBefore: string | null = null;
  let minMonthAfter: string | null = null;
  let breakevenBefore: string | null = null;
  let breakevenAfter: string | null = null;

  for (const row of ordered) {
    const before = row.beforeFinancing ?? 0;
    const after = row.afterFinancing ?? 0;
    cumulativeBefore += before;
    cumulativeAfter += after;

    if (cumulativeBefore < minBefore) {
      minBefore = cumulativeBefore;
      minMonthBefore = row.month;
      breakevenBefore = null;
    }
    if (cumulativeAfter < minAfter) {
      minAfter = cumulativeAfter;
      minMonthAfter = row.month;
      breakevenAfter = null;
    }
    if (breakevenBefore === null && minMonthBefore !== null && cumulativeBefore >= 0) {
      breakevenBefore = row.month;
    }
    if (breakevenAfter === null && minMonthAfter !== null && cumulativeAfter >= 0) {
      breakevenAfter = row.month;
    }

    points.push({
      month: row.month,
      beforeFinancing: before,
      afterFinancing: after,
      cumulativeBefore,
      cumulativeAfter,
    });
  }

  const irr = (select: (p: ProjectionPoint) => number) =>
    points.length > 0 ? annualIrr(points.map((p) => ({ month: p.month, value: select(p) }))) : null;

  return {
    points,
    summary: {
      months: points.length,
      start: points[0]?.month ?? null,
      end: points[points.length - 1]?.month ?? null,
      totalBefore: cumulativeBefore,
      totalAfter: cumulativeAfter,
      financingCost: cumulativeBefore - cumulativeAfter,
      peakExposureBefore: Math.abs(minBefore),
      peakExposureAfter: Math.abs(minAfter),
      peakExposureMonthBefore: minMonthBefore,
      peakExposureMonthAfter: minMonthAfter,
      breakevenMonthBefore: breakevenBefore,
      breakevenMonthAfter: breakevenAfter,
      irrBefore: irr((p) => p.beforeFinancing),
      irrAfter: irr((p) => p.afterFinancing),
      capitalSavedByFinancing: Math.abs(minBefore) - Math.abs(minAfter),
    },
  };
}

/** Uma projeção alocada a um book: `stakePct` é a fatia do projeto (100 é o projeto inteiro). */
export interface AllocatedProjection {
  projectId: string;
  stakePct: number;
  rows: readonly ProjectionRow[];
}

/**
 * Soma as projeções MÊS A MÊS e devolve a curva consolidada (regra de dado do book: soma fluxos,
 * nunca métricas). A alocação multiplica o fluxo de cada mês, e não o resultado final, porque é o
 * fluxo que diz quando o capital sai e quando volta. Passa pelo mesmo `computeProjection` de um
 * projeto só: um book de um projeto só reporta exatamente o que ele reporta, e o capital exigido
 * do book é o pior ponto da curva somada, não a soma dos piores meses.
 */
export function consolidateProjection(series: readonly AllocatedProjection[]): ProjectionView {
  const byMonth = new Map<string, { before: number; after: number }>();
  for (const serie of series) {
    const factor = serie.stakePct / 100;
    for (const row of serie.rows) {
      const acc = byMonth.get(row.month) ?? { before: 0, after: 0 };
      acc.before += (row.beforeFinancing ?? 0) * factor;
      acc.after += (row.afterFinancing ?? 0) * factor;
      byMonth.set(row.month, acc);
    }
  }
  const rows: ProjectionRow[] = [...byMonth.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({ month, beforeFinancing: v.before, afterFinancing: v.after }));
  return computeProjection(rows);
}

/**
 * O capital que o projeto ainda pode exigir, contado de `asOf` em diante: a distância entre o
 * caixa acumulado do mês anterior e o pior ponto que ainda está pela frente. O que já foi aportado
 * não conta de novo, e um projeto que já passou do fundo do poço devolve zero.
 */
export function outstandingCapital(points: readonly ProjectionPoint[], asOf: string): number {
  const currentMonth = asOf.slice(0, 7);
  const future = points.filter((p) => p.month >= currentMonth);
  if (future.length === 0) return 0;
  const before = points.filter((p) => p.month < currentMonth);
  const base = before.length > 0 ? before[before.length - 1].cumulativeAfter : 0;
  const worst = Math.min(...future.map((p) => p.cumulativeAfter));
  return Math.max(0, base - worst);
}

/**
 * O ticket médio: VGV por unidade. Nulo quando falta uma das pontas: dividir por zero unidades
 * daria infinito, e devolver zero fingiria um ticket que ninguém apurou.
 */
export function averageTicket(
  vgv: number | null | undefined,
  units: number | null | undefined,
): number | null {
  if (vgv == null || units == null || units <= 0 || vgv <= 0) return null;
  return vgv / units;
}
