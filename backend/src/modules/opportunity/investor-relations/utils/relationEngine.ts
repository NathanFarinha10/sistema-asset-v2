import { isClosedStage, LOST_STAGE, PARTY_STAGES, registryOf, WON_STAGE } from './relationRules';

/**
 * O motor do painel de Relações com Investidores (ADR 0008): função pura, com a metodologia
 * versionada. A tela lê este resultado; ela nunca conta relação nem refaz percentual. Cada
 * número tem o seu registro no catálogo de métricas (`ri_*`).
 *
 * Metodologia 2.0.0 (a 1.0.0 contava também as tarefas, que saíram da página):
 * - **Funil:** só as relações que têm etapa; quem entrou direto no cadastro não passou por ele.
 * - **Em prospecção:** relações do funil com a etapa aberta. Não há valor financeiro: a página
 *   gerencia investidores e parceiros, não negócios.
 * - **Cadastros:** relações com data de entrada, separadas em Investidores e Parceiros pelo tipo,
 *   cada uma com a sua situação (ativo ou inativo).
 * - **Conversão e ciclo:** só as relações encerradas nos últimos 12 meses. Conversão =
 *   fechadas ÷ (fechadas + perdidas). Ciclo = média de dias entre o cadastro e o fechamento
 *   das fechadas.
 * - **Parada:** aberta sem interação registrada (ou, se nunca houve, sem ser criada) há mais de
 *   30 dias.
 */

export const RELATION_METHODOLOGY = '2.0.0';
export const STALE_AFTER_DAYS = 30;
export const WINDOW_DAYS = 30;
export const CONVERSION_WINDOW_DAYS = 365;

export interface EnginePartyInput {
  id: string;
  /** Nula = entrou direto no cadastro, sem passar pelo funil. */
  stage: string | null;
  playerType: string;
  institutionTypes: string[];
  areas: string[];
  classification: string | null;
  createdAt: Date;
  closedAt: Date | null;
  /** Quando entrou no cadastro; nula enquanto é só prospecção. */
  registeredAt: Date | null;
  /** tivo ou inativo; nula fora do cadastro. */
  relationshipStatus: string | null;
  /** A última interação registrada; nula se nunca houve. */
  lastInteractionAt: Date | null;
}

export interface EngineInteractionInput {
  occurredAt: Date;
}

export interface RelationSummary {
  methodology: string;
  /** Todas as relações, do funil e dos cadastros. */
  total: number;
  /** Relações abertas. */
  open: { count: number };
  won: { count: number };
  lost: { count: number };
  byStage: { stage: string; count: number; sharePct: number }[];
  /** Taxa de conversão dos últimos 12 meses; nula sem encerramentos no período. */
  conversionPct: number | null;
  closedInWindow: { won: number; lost: number };
  /** Ciclo médio em dias das fechadas nos últimos 12 meses; nulo sem fechadas. */
  cycleDays: number | null;
  stale: { count: number; ids: string[] };
  newInWindow: number;
  interactionsInWindow: number;
  /** Quantas relações há em cada cadastro, ativas e inativas. */
  registry: Record<'investidores' | 'parceiros', { active: number; inactive: number }>;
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
  allParties: EnginePartyInput[],
  interactions: EngineInteractionInput[],
  now: Date,
): RelationSummary {
  /** O funil: só quem tem etapa. */
  const parties = allParties.filter((p) => p.stage !== null);
  const open = parties.filter((p) => !isClosedStage(p.stage as string));
  const within = (date: Date | null, days: number) =>
    date !== null && daysBetween(date, now) <= days && daysBetween(date, now) >= 0;

  const byStage = PARTY_STAGES.map((s) => {
    const rows = open.filter((p) => p.stage === s.id);
    return {
      stage: s.id,
      count: rows.length,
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

  const registry = {
    investidores: { active: 0, inactive: 0 },
    parceiros: { active: 0, inactive: 0 },
  };
  for (const p of allParties) {
    if (p.registeredAt === null) continue;
    registry[registryOf(p.playerType)][
      p.relationshipStatus === 'inativo' ? 'inactive' : 'active'
    ] += 1;
  }

  return {
    methodology: RELATION_METHODOLOGY,
    total: allParties.length,
    open: { count: open.length },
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
    newInWindow: allParties.filter((p) => within(p.createdAt, WINDOW_DAYS)).length,
    interactionsInWindow: interactions.filter((i) => within(i.occurredAt, WINDOW_DAYS)).length,
    registry,
    byPlayerType: tally(open.map((p) => p.playerType)),
    byInstitution: tally(open.flatMap((p) => p.institutionTypes)),
    byArea: tally(open.flatMap((p) => p.areas)),
    byClassification: tally(open.map((p) => p.classification ?? 'sem')),
  };
}
