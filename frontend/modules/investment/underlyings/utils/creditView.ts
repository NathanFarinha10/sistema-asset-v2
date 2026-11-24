import { EMPTY_VALUE, formatNumber } from '@/shared/utils/format';

import type { CreditRow } from '../schemas/credit.schemas';

/** As etapas da execução 9.514 que o analista registra, na ordem do rito e depois as fora dele. */
export const EXECUTION_STAGE_OPTIONS = [
  { id: 'docs', label: 'Solicitação de docs' },
  { id: 'notificacao', label: 'Notificação' },
  { id: 'consolidacao', label: 'Consolidação' },
  { id: 'leiloeiro', label: 'Contratação de leiloeiro' },
  { id: 'leilao1', label: '1º leilão' },
  { id: 'leilao2', label: '2º leilão' },
  { id: 'estoque', label: 'Estoque' },
  { id: 'judicial', label: 'Processo judicial' },
  { id: 'negociacao', label: 'Negociação extrajudicial' },
] as const;

/** As decisões de análise, na ordem da tela, e as que pedem o segundo olho. */
export const ANALYSIS_KIND_LABELS: Record<string, string> = {
  dscr: 'DSCR',
  qualitative: 'Nota qualitativa',
  committee_rating: 'Rating do comitê',
  manual_eligibility: 'Elegibilidade manual',
  declared_default: 'Default declarado',
  in_recovery: 'Em recuperação',
};

export const APPROVAL_REQUIRED_KINDS: readonly string[] = [
  'committee_rating',
  'manual_eligibility',
  'declared_default',
  'in_recovery',
];

/** O valor de uma decisão em texto curto; vazio é "sem decisão". */
export function formatDecision(
  value: number | string | boolean | { score: number; justification?: string } | null | undefined
): string {
  if (value === null || value === undefined) return 'Sem decisão';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'object') return formatNumber(value.score, 0);
  if (typeof value === 'number') return formatNumber(value, 2);
  return value;
}

/** "1.234,56" e "1234.56" viram número; vazio ou lixo viram nulo (nunca zero). */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes(',') ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** As abas do lastro que já têm conteúdo (a aba sem conteúdo não aparece). */
export const CREDIT_TABS = [
  'panorama',
  'carteira',
  'analise',
  'risco',
  'governanca',
  'cadastro',
] as const;
export type CreditTab = (typeof CREDIT_TABS)[number];
export const isCreditTab = (tab: string): tab is CreditTab =>
  (CREDIT_TABS as readonly string[]).includes(tab);

/** As sub-abas, na ordem do `navegacao.json`; só entram as que têm conteúdo. */
const SUB_TABS: Partial<Record<CreditTab, readonly string[]>> = {
  carteira: ['extrato-do-colateral', 'quem-carrega'],
  risco: ['inadimplencia-e-pdd', 'simulador-de-pdd', 'execucao-9514'],
};

export const CREDIT_SUB_TAB_LABELS: Record<string, string> = {
  'extrato-do-colateral': 'Extrato do colateral',
  'quem-carrega': 'Quem carrega',
  'inadimplencia-e-pdd': 'Inadimplência e PDD',
  'simulador-de-pdd': 'Simulador de PDD',
  'execucao-9514': 'Execução 9.514',
};

export const creditSubTabs = (tab: string): readonly string[] =>
  isCreditTab(tab) ? (SUB_TABS[tab] ?? []) : [];
export const defaultCreditSubTab = (tab: string): string | undefined => creditSubTabs(tab)[0];
export const isCreditSubTab = (tab: string, sub: string | undefined): boolean =>
  sub !== undefined && creditSubTabs(tab).includes(sub);

/** Percentual que a API já devolve em pontos (55,25 → "55,25%"); vazio é "—", nunca zero. */
export function formatPoints(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return `${formatNumber(value, digits)}%`;
}

/** O mês de emissão (AAAA-MM) como MM/AAAA; o que não tem essa forma volta como veio. */
export function formatIssuedMonth(month: string | null | undefined): string | null {
  if (!month) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  return match ? `${match[2]}/${match[1]}` : month;
}

/** A nota 0–100 com uma casa; vazio é "—". */
export const formatScore = (value: number | null | undefined): string =>
  value === null || value === undefined ? EMPTY_VALUE : formatNumber(value, 1);

/** Os campos que o analista pode corrigir, como a API os nomeia, para a tela. */
export const CORRECTED_FIELD_LABELS: Record<string, string> = {
  balance: 'Saldo devedor',
  collateralValue: 'Valor da garantia',
  overdueAmount: 'Valor inadimplente',
  daysPastDue: 'Dias de atraso',
  paidInstallments: 'Parcelas pagas',
  totalInstallments: 'Parcelas totais',
  rate: 'Taxa',
  indexer: 'Indexador',
  duration: 'Duration',
  maturity: 'Vencimento',
  debtorName: 'Devedor',
  vehicle: 'Veículo',
};

export const fieldLabel = (field: string): string => CORRECTED_FIELD_LABELS[field] ?? field;

/** Como cada campo corrigível é digitado: número, data ou texto. */
export const CORRECTED_FIELD_KINDS: Record<string, 'number' | 'date' | 'text'> = {
  balance: 'number',
  collateralValue: 'number',
  overdueAmount: 'number',
  daysPastDue: 'number',
  paidInstallments: 'number',
  totalInstallments: 'number',
  rate: 'number',
  duration: 'number',
  maturity: 'date',
  indexer: 'text',
  debtorName: 'text',
  vehicle: 'text',
};

export const FACT_SOURCE_LABELS: Record<string, string> = {
  sistema_anterior: 'Sistema anterior',
  servicer: 'Servicer',
  manual: 'Manual',
};

export const sourceLabel = (source: string): string => FACT_SOURCE_LABELS[source] ?? source;

export const PENDENCY_LABELS: Record<string, string> = {
  cci_sem_cadastro: 'CCI sem cadastro',
  cci_ausente_no_arquivo: 'Sumiu do arquivo da servicer',
  cetip_novo: 'CETIP a incluir no cadastro',
  servicer_diverge_da_correcao: 'Servicer discorda da correção',
};

export const pendencyLabel = (kind: string): string => PENDENCY_LABELS[kind] ?? kind;

/** A situação de um item da fila de Atividades. */
export const PENDENCY_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberta',
  IN_PROGRESS: 'Em andamento',
  WAITING: 'Aguardando',
};

export const pendencyStatusLabel = (status: string): string =>
  PENDENCY_STATUS_LABELS[status] ?? status;

export const STEP_STATE_LABELS: Record<'done' | 'current' | 'pending', string> = {
  done: 'Feita',
  current: 'Atual',
  pending: 'Pendente',
};

/** O que a pessoa precisa olhar numa CCI: o que não fecha, em frases curtas. */
export function attentionOf(row: CreditRow): string[] {
  const items: string[] = [];
  if (!row.confirmada_no_arquivo_mais_recente) {
    items.push('Não veio no arquivo mais recente da servicer: a posição está sem confirmar.');
  }
  if (row.valor_garantia === null) items.push('Sem valor de garantia: o LTV não se calcula.');
  if (row.avaliacao?.rating.preliminar) {
    items.push(
      `Rating preliminar: a cobertura é de ${formatPoints(row.avaliacao.rating.cobertura * 100, 0)}, abaixo do mínimo da metodologia.`
    );
  }
  if (
    row.parcelas_pagas !== null &&
    row.parcelas_total !== null &&
    row.parcelas_pagas > row.parcelas_total
  ) {
    items.push(
      `${formatNumber(row.parcelas_pagas)} parcelas pagas de ${formatNumber(row.parcelas_total)}.`
    );
  }
  if (row.execucao.etapa && row.execucao.dias_na_etapa === null) {
    items.push('Em execução sem marco datado: os dias na etapa são desconhecidos.');
  }
  return items;
}

export interface CreditFilter {
  search: string;
  vehicle: string | null;
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** A busca (nome, códigos e devedor, sem acento nem caixa) e o veículo. */
export function filterCredits(rows: readonly CreditRow[], filter: CreditFilter): CreditRow[] {
  const needle = fold(filter.search.trim());
  return rows.filter((row) => {
    if (filter.vehicle !== null && row.veiculo?.nome !== filter.vehicle) return false;
    if (!needle) return true;
    return [row.nome, row.codigos.servicer, row.codigos.cetip, row.devedor]
      .filter((value): value is string => !!value)
      .some((value) => fold(value).includes(needle));
  });
}

/** Os veículos presentes na lista, do maior saldo para o menor. */
export function vehiclesOf(rows: readonly CreditRow[]): { name: string; count: number }[] {
  const totals = new Map<string, { balance: number; count: number }>();
  for (const row of rows) {
    const name = row.veiculo?.nome;
    if (!name) continue;
    const current = totals.get(name) ?? { balance: 0, count: 0 };
    totals.set(name, { balance: current.balance + row.saldo_devedor, count: current.count + 1 });
  }
  return [...totals.entries()]
    .sort((a, b) => b[1].balance - a[1].balance || a[0].localeCompare(b[0]))
    .map(([name, value]) => ({ name, count: value.count }));
}
