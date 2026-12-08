import { isOverdue } from '@shared/domain/calendar';

import { isClosedStage, isTaskOpen, LOST_STAGE, PARTY_STAGES, WON_STAGE } from './relationRules';

/**
 * O motor do painel de Relações com Investidores (ADR 0008): função pura, com a metodologia
 * versionada. A tela lê este resultado; ela nunca conta relação nem refaz percentual. Cada
 * número tem o seu registro no catálogo de métricas (`ri_*`).
 *
 * Metodologia 1.0.0:
 * - **Em prospecção:** relações com a etapa aberta; o ticket é a soma do que se espera captar
 *   (relação sem ticket é contada à parte, nunca como zero).
 * - **Conversão e ciclo:** só as relações encerradas nos últimos 12 meses. Conversão =
 *   fechadas ÷ (fechadas + perdidas). Ciclo = média de dias entre o cadastro e o fechamento
 *   das fechadas.
 * - **Parada:** aberta sem interação registrada (ou, se nunca houve, sem ser criada) há mais de
 *   30 dias.
 */

export const RELATION_METHODOLOGY = '1.0.0';
export const STALE_AFTER_DAYS = 30;
export const WINDOW_DAYS = 30;
export const CONVERSION_WINDOW_DAYS = 365;

export interface EnginePartyInput {
  id: string;
  stage: string;
  playerType: string;
  institutionTypes: string[];
  areas: string[];
  classification: string | null;
  estimatedTicket: number | null;
  createdAt: Date;
  closedAt: Date | null;
  /** A última interação registrada; nula se nunca houve. */
  lastInteractionAt: Date | null;
}

export interface EngineTaskInput {
  id: string;
  column: string;
  /** AAAA-MM-DD. */
  dueDate: string | null;
  doneAt: Date | null;
}

export interface EngineInteractionInput {
  occurredAt: Date;
}

export interface RelationSummary {
  methodology: string;
  /** Todas as relações cadastradas, abertas ou encerradas. */
  total: number;
  /** Relações abertas, e o ticket esperado delas. */
  open: { count: number; ticket: number; withoutTicket: number };
  won: { count: number };
  lost: { count: number };
  byStage: { stage: string; count: number; ticket: number; sharePct: number }[];
  /** Taxa de conversão dos últimos 12 meses; nula sem encerramentos no período. */
  conversionPct: number | null;
  closedInWindow: { won: number; lost: number };
  /** Ciclo médio em dias das fechadas nos últimos 12 meses; nulo sem fechadas. */
  cycleDays: number | null;
  stale: { count: number; ids: string[] };
  newInWindow: number;
  interactionsInWindow: number;
  tasks: { open: number; overdue: number; doneInWindow: number };
  /** Contagens das relações abertas, por catálogo. */
  byPlayerType: Tally[];
  byInstitution: Tally[];
  byArea: Tally[];
  byClassification: Tally[];
}

const DAY_MS = 86_400_000;
const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY_MS;

export interface Tally {
  id: string;
  count: number;
  /** A participação na soma da distribuição, de 0 a 100 (a tela não calcula o %). */
  sharePct: number;
}

function tally(keys: string[]): Tally[] {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts.entries()]
    .map(([id, count]) => ({ id, count, sharePct: (count / keys.length) * 100 }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

export function summarizeRelations(
  parties: EnginePartyInput[],
  tasks: EngineTaskInput[],
  interactions: EngineInteractionInput[],
  now: Date,
): RelationSummary {
  const open = parties.filter((p) => !isClosedStage(p.stage));
  const within = (date: Date | null, days: number) =>
    date !== null && daysBetween(date, now) <= days && daysBetween(date, now) >= 0;

  const byStage = PARTY_STAGES.map((s) => {
    const rows = open.filter((p) => p.stage === s.id);
    return {
      stage: s.id,
      count: rows.length,
      ticket: rows.reduce((sum, p) => sum + (p.estimatedTicket ?? 0), 0),
      sharePct: open.length === 0 ? 0 : (rows.length / open.length) * 100,
    };
  });

  const wonRecent = parties.filter(
    (p) => p.stage === WON_STAGE && within(p.closedAt, CONVERSION_WINDOW_DAYS),
  );
  const lostRecent = parties.filter(
    (p) => p.stage === LOST_STAGE && within(p.closedAt, CONVERSION_WINDOW_DAYS),
  );
  const decided = wonRecent.length + lostRecent.length;
  const cycles = wonRecent.map((p) => daysBetween(p.createdAt, p.closedAt as Date));

  const stale = open.filter(
    (p) => daysBetween(p.lastInteractionAt ?? p.createdAt, now) > STALE_AFTER_DAYS,
  );

  const openTasks = tasks.filter((t) => isTaskOpen(t.column));

  return {
    methodology: RELATION_METHODOLOGY,
    total: parties.length,
    open: {
      count: open.length,
      ticket: open.reduce((sum, p) => sum + (p.estimatedTicket ?? 0), 0),
      withoutTicket: open.filter((p) => p.estimatedTicket === null).length,
    },
    won: { count: parties.filter((p) => p.stage === WON_STAGE).length },
    lost: { count: parties.filter((p) => p.stage === LOST_STAGE).length },
    byStage,
    conversionPct: decided === 0 ? null : (wonRecent.length / decided) * 100,
    closedInWindow: { won: wonRecent.length, lost: lostRecent.length },
    cycleDays: cycles.length === 0 ? null : cycles.reduce((a, b) => a + b, 0) / cycles.length,
    stale: {
      count: stale.length,
      ids: stale
        .sort(
          (a, b) =>
            (a.lastInteractionAt ?? a.createdAt).getTime() -
            (b.lastInteractionAt ?? b.createdAt).getTime(),
        )
        .map((p) => p.id),
    },
    newInWindow: parties.filter((p) => within(p.createdAt, WINDOW_DAYS)).length,
    interactionsInWindow: interactions.filter((i) => within(i.occurredAt, WINDOW_DAYS)).length,
    tasks: {
      open: openTasks.length,
      overdue: openTasks.filter((t) => isOverdue(t.dueDate, now)).length,
      doneInWindow: tasks.filter((t) => within(t.doneAt, WINDOW_DAYS)).length,
    },
    byPlayerType: tally(open.map((p) => p.playerType)),
    byInstitution: tally(open.flatMap((p) => p.institutionTypes)),
    byArea: tally(open.flatMap((p) => p.areas)),
    byClassification: tally(open.map((p) => p.classification ?? 'sem')),
  };
}
