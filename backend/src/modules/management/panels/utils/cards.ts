import { z } from 'zod';

import { METRICS } from '@shared/domain/metrics';

/**
 * Os cartões que um painel aceita (Dashboard Geral › Painéis salvos; pacote dashboard-geral,
 * fase C). Cada cartão é uma métrica do catálogo (ADR 0008) com os parâmetros dela: o painel não
 * cria número novo, só escolhe e arruma os que existem.
 */

const manager = z
  .string()
  .regex(/^(\d{14}|nao_informada)$/, 'Gestora: CNPJ com 14 dígitos ou nao_informada')
  .optional();

export const CARD_PARAMS = {
  aum_bruto: z.object({ gestora: manager }),
  aum_variacao: z.object({
    gestora: manager,
    comparacao: z.enum(['dias_30', 'fim_do_ano', 'meses_12'], { message: 'Comparação inválida' }),
  }),
  receita_gestao_estimada: z.object({ gestora: manager }),
  captacao_liquida_estimada: z.object({ gestora: manager }),
  variacao_cota: z.object({ gestora: manager }),
  exposicao_por_classe_ativo: z.object({}),
  fechamento_do_dia: z.object({}),
  cota_oficial_vs_gerencial: z.object({}),
  taxa_diaria_anualizada: z.object({
    serie: z.enum(['CDI', 'SELIC'], { message: 'Série de taxa diária inválida' }),
  }),
  acumulado_indice: z.object({
    serie: z.string().regex(/^[A-Z_]{2,20}$/, 'Código de série inválido'),
    periodo: z.enum(['doze_meses', 'no_ano'], { message: 'Período inválido' }),
  }),
  focus_mediana: z.object({
    indicador: z.enum(['IPCA', 'Selic', 'PIB Total', 'Câmbio', 'IGP-M'], {
      message: 'Indicador do Focus inválido',
    }),
  }),
  curva_ettj: z.object({}),
} as const;

export type CardMetric = keyof typeof CARD_PARAMS;

export const CARD_METRICS = Object.keys(CARD_PARAMS) as CardMetric[];

const isCardMetric = (id: string): id is CardMetric => id in CARD_PARAMS;

export interface CardInput {
  metricId: string;
  params: unknown;
}

/**
 * Confere os cartões de um painel: a métrica existe no catálogo, o painel a aceita e os
 * parâmetros valem para ela. Devolve os cartões limpos, ou os problemas.
 */
export function validateCards(
  cards: CardInput[],
):
  | { ok: true; cards: { metricId: CardMetric; params: Record<string, unknown> }[] }
  | { ok: false; problems: string[] } {
  const catalog = new Set(METRICS.map((m) => m.id));
  const problems: string[] = [];
  const clean: { metricId: CardMetric; params: Record<string, unknown> }[] = [];
  cards.forEach((card, i) => {
    const where = `Cartão ${i + 1}`;
    if (!catalog.has(card.metricId)) {
      problems.push(`${where}: a métrica ${card.metricId} não está no catálogo.`);
      return;
    }
    if (!isCardMetric(card.metricId)) {
      problems.push(`${where}: a métrica ${card.metricId} ainda não tem cartão.`);
      return;
    }
    const parsed = CARD_PARAMS[card.metricId].safeParse(card.params ?? {});
    if (!parsed.success) {
      problems.push(`${where}: ${parsed.error.issues[0]?.message ?? 'parâmetros inválidos'}.`);
      return;
    }
    clean.push({ metricId: card.metricId, params: parsed.data as Record<string, unknown> });
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, cards: clean };
}

export interface PanelAccess {
  ownerId: string;
  visibility: string;
  archivedAt: Date | null;
}

/** Vê: o dono, ou qualquer pessoa logada quando o painel está compartilhado e não arquivado. */
export function canView(panel: PanelAccess, userId: string | null): boolean {
  if (userId && panel.ownerId === userId) return true;
  return panel.visibility === 'compartilhado' && panel.archivedAt === null && userId !== null;
}

/** Edita, arquiva e compartilha: só o dono. */
export function canEdit(panel: PanelAccess, userId: string | null): boolean {
  return userId !== null && panel.ownerId === userId;
}
