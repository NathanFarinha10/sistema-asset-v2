import type { DataStatus } from '@/shared/components/ui/StatusSeal';

import type { FundOverview, PositionSummary } from '../schemas/funds.schemas';

/**
 * O estado do dado de uma carteira (DESIGN.md › Estado do dado): a do administrador (XML) é
 * oficial; a memória de cálculo é a planilha do backoffice, lançada à mão (manual).
 */
export function positionStatus(position: Pick<PositionSummary, 'fonte'>): DataStatus {
  return position.fonte === 'xml_anbima' ? 'official' : 'manual';
}

/** O estado do PL do fundo: oficial só se todas as classes vivas vêm do administrador. */
export function fundStatus(fund: FundOverview): DataStatus | undefined {
  const live = fund.classes.filter((c) => !c.encerrada && c.ultima_carteira);
  if (fund.pl === null || live.length === 0) return undefined;
  return live.every((c) => c.ultima_carteira?.fonte === 'xml_anbima') ? 'official' : 'manual';
}

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

export const GAP_LABELS: Record<NonNullable<FundOverview['pl_ausente']>, string> = {
  sem_carteira: 'Sem carteira até a data',
  classe_sem_carteira: 'Alguma classe ainda sem carteira',
  datas_diferentes: 'Classes com carteiras de dias diferentes',
};

export const CLASS_KIND_LABELS: Record<string, string> = {
  unica: 'Única',
  senior: 'Sênior',
  mezanino: 'Mezanino',
  subordinada: 'Subordinada',
};

/** Atraso de carteira que merece cor de alerta: mais de uma semana. */
export const isLate = (days: number | null) => days !== null && days > 7;

/** As abas do fundo que já têm conteúdo (a aba sem conteúdo não aparece). */
export const FUND_TABS = ['panorama', 'carteira', 'cadastro'] as const;
export type FundTab = (typeof FUND_TABS)[number];
export const isFundTab = (tab: string): tab is FundTab =>
  (FUND_TABS as readonly string[]).includes(tab);
