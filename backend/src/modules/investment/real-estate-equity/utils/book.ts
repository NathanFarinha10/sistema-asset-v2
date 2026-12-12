import {
  consolidateConstruction,
  constructionCurve,
  projectTimeline,
  type ConsolidatedConstruction,
  type ProjectTimeline,
} from './constructionCurve';
import { averageTicket, consolidateProjection, type ProjectionSummary } from './projection';
import type { ProjectionView } from './projection';
import type { EquityProject } from './dashboard';
import { projectionOf } from './dashboard';

/**
 * O book do Real Estate Equity (pacote real-estate-equity, regra 1.8): um CENÁRIO DE ALOCAÇÃO
 * sobre fluxos de empreendimentos, uma fatia de cada. Não é posição: não tem valor, nem caixa, nem
 * aporte realizado, e a fatia não tem vigência de posse. Função pura.
 *
 * - **Soma fluxos, nunca métricas.** O capital exigido do book é o pior ponto da curva somada mês a
 *   mês (Palme Book: R$ 52,6 mi, e não os R$ 79,6 mi da soma dos piores meses).
 * - **Dois cenários que não se misturam:** sem financiamento (capital próprio) e com financiamento à
 *   produção. Um número "médio" dos dois não descreve projeto nenhum.
 * - **A fatia multiplica o fluxo de cada mês**, não o resultado final.
 */

export const BOOK_METHOD_VERSION = '1.0.0';

export type FinancingScenario = 'before' | 'after';

export interface BookAllocation {
  project: EquityProject;
  /** A fatia do projeto que o book compra, de 0 (exclusivo) a 100. */
  stakePct: number;
}

export interface BookItemScenario {
  /** O capital exigido: o pior ponto da curva do projeto, na parte alocada. */
  peakExposure: number;
  profit: number;
  irr: number | null;
  breakevenMonth: string | null;
}

export interface BookItem {
  projectId: string;
  name: string;
  phase: string | null;
  city: string | null;
  state: string | null;
  stakePct: number;
  allocatedVgv: number;
  /** Unidades na parte alocada: 50% de um projeto de 100 unidades são 50. */
  allocatedUnits: number | null;
  averageTicket: number | null;
  start: string | null;
  end: string | null;
  /** Nulo sem fluxo importado: o projeto entra no book mas não pesa no caixa, e a tela diz. */
  scenarios: Record<FinancingScenario, BookItemScenario> | null;
  /** O fluxo do mês do projeto, na parte alocada (vazio sem fluxo): o que compõe o caixa do book. */
  monthlyFlow: { month: string; beforeFinancing: number; afterFinancing: number }[];
}

export interface BookResult {
  totalAllocatedVgv: number;
  totalAllocatedUnits: number;
  /** O consolidado nos dois cenários: pico de capital, payback, TIR, resultado e horizonte. */
  summary: ProjectionSummary;
  monthlyFlow: ProjectionView['points'];
  items: BookItem[];
  construction: ConsolidatedConstruction;
  timeline: ProjectTimeline[];
  /** Os projetos do book sem fluxo importado. */
  withoutFlow: string[];
}

const fraction = (value: number | null | undefined, stakePct: number) =>
  value === null || value === undefined ? null : (value * stakePct) / 100;

/**
 * Simula o book: consolida a projeção mês a mês, a obra no calendário e a linha do tempo de cada
 * projeto. `referenceMonth` é o mês de referência da obra executada (a função não lê o relógio).
 */
export function simulateBook(
  allocations: readonly BookAllocation[],
  referenceMonth: string,
): BookResult {
  const projected = allocations.map((a) => ({
    allocation: a,
    projection: projectionOf(a.project.flowRows),
  }));

  const consolidated = consolidateProjection(
    projected.map(({ allocation, projection }) => ({
      projectId: allocation.project.id,
      stakePct: allocation.stakePct,
      rows: (projection?.points ?? []).map((p) => ({
        month: p.month,
        beforeFinancing: p.beforeFinancing,
        afterFinancing: p.afterFinancing,
      })),
    })),
  );

  const items: BookItem[] = projected.map(({ allocation, projection }) => {
    const { project, stakePct } = allocation;
    // O projeto sozinho, na parte alocada, passa pela mesma conta do consolidado.
    const ownView = projection
      ? consolidateProjection([
          {
            projectId: project.id,
            stakePct,
            rows: projection.points.map((p) => ({
              month: p.month,
              beforeFinancing: p.beforeFinancing,
              afterFinancing: p.afterFinancing,
            })),
          },
        ])
      : null;
    const own = ownView?.summary ?? null;
    return {
      projectId: project.id,
      name: project.name,
      phase: project.facts?.phase ?? null,
      city: project.facts?.city ?? null,
      state: project.facts?.state ?? null,
      stakePct,
      allocatedVgv: fraction(project.facts?.vgv, stakePct) ?? 0,
      allocatedUnits: fraction(project.facts?.units, stakePct),
      averageTicket: averageTicket(project.facts?.vgv, project.facts?.units),
      start: own?.start ?? null,
      end: own?.end ?? null,
      scenarios: own
        ? {
            before: {
              peakExposure: own.peakExposureBefore,
              profit: own.totalBefore,
              irr: own.irrBefore,
              breakevenMonth: own.breakevenMonthBefore,
            },
            after: {
              peakExposure: own.peakExposureAfter,
              profit: own.totalAfter,
              irr: own.irrAfter,
              breakevenMonth: own.breakevenMonthAfter,
            },
          }
        : null,
      monthlyFlow: (ownView?.points ?? []).map((p) => ({
        month: p.month,
        beforeFinancing: p.beforeFinancing,
        afterFinancing: p.afterFinancing,
      })),
    };
  });

  return {
    totalAllocatedVgv: items.reduce((acc, i) => acc + i.allocatedVgv, 0),
    totalAllocatedUnits: items.reduce((acc, i) => acc + (i.allocatedUnits ?? 0), 0),
    summary: consolidated.summary,
    monthlyFlow: consolidated.points,
    items,
    construction: consolidateConstruction(
      allocations.map((a) => ({
        curve: constructionCurve(a.project.flowRows, referenceMonth),
        stakePct: a.stakePct,
        name: a.project.name,
      })),
      referenceMonth,
    ),
    timeline: allocations.map((a) =>
      projectTimeline(
        {
          projectId: a.project.id,
          name: a.project.name,
          stakePct: a.stakePct,
          status: a.project.facts?.phase ?? 'indefinida',
        },
        a.project.flowRows,
        referenceMonth,
        a.project.measurements ?? [],
      ),
    ),
    withoutFlow: projected
      .filter((p) => p.projection === null)
      .map((p) => p.allocation.project.name),
  };
}
