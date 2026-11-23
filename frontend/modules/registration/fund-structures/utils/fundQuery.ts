import { z } from 'zod';

import { FUND_ISSUE_LABELS, type FundIssueFilter } from '../types/fund.types';

/** As abas da ficha do fundo no painel (`?ficha=`), pedido do usuário de 16/11/2026. */
export const FUND_RECORD_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'classes', label: 'Classes' },
  { id: 'taxas', label: 'Taxas e prazos' },
  { id: 'ficha', label: 'Ficha completa' },
  { id: 'contas', label: 'Contas' },
  { id: 'fontes', label: 'Fontes' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type FundRecordTab = (typeof FUND_RECORD_TABS)[number]['id'];

/**
 * Estado da lista de fundos na URL: `?busca=`, `?pendencia=`, `?fundo=` (painel aberto) e
 * `?ficha=` (a aba da ficha; trocar de fundo volta para o resumo).
 */
export interface FundListState {
  search: string;
  issue: FundIssueFilter;
  openId: string | null;
  tab: FundRecordTab;
  /** ?novo_da_estruturacao=: abre o Novo fundo preenchido com um fundo em estruturação. */
  fromStructuring: string | null;
}

const issueSchema = z.enum([
  'todos',
  'com_pendencia',
  ...(Object.keys(FUND_ISSUE_LABELS) as (keyof typeof FUND_ISSUE_LABELS)[]),
]);
const uuidSchema = z.uuid();
const tabSchema = z.enum(
  FUND_RECORD_TABS.map((tab) => tab.id) as [FundRecordTab, ...FundRecordTab[]]
);

/** São dezenas de fundos: a lista abre inteira ("todos"); valor inválido é ignorado. */
export function parseFundListState(params: Pick<URLSearchParams, 'get'>): FundListState {
  const issue = issueSchema.safeParse(params.get('pendencia'));
  const openId = uuidSchema.safeParse(params.get('fundo'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  const fromStructuring = uuidSchema.safeParse(params.get('novo_da_estruturacao'));
  return {
    search: (params.get('busca') ?? '').trim().slice(0, 120),
    issue: issue.success ? issue.data : 'todos',
    openId: openId.success ? openId.data : null,
    tab: tab.success ? tab.data : 'resumo',
    fromStructuring: fromStructuring.success ? fromStructuring.data : null,
  };
}

export function withFundListState(
  current: URLSearchParams,
  change: Partial<FundListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.search !== undefined) set('busca', change.search.trim());
  if (change.issue !== undefined) set('pendencia', change.issue === 'todos' ? null : change.issue);
  if (change.openId !== undefined) {
    set('fundo', change.openId);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  if (change.fromStructuring !== undefined) set('novo_da_estruturacao', change.fromStructuring);
  return next;
}

export function toFundApiQuery(
  state: FundListState,
  context: { referenceDate: string | null; knownAt: string | null }
): URLSearchParams {
  const query = new URLSearchParams();
  if (state.search) query.set('busca', state.search);
  if (state.issue !== 'todos') query.set('pendencia', state.issue);
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  return query;
}

/** Taxa em % ao ano, como a ficha guarda (1 → "1,00% a.a."). */
export function formatFee(value: number | null): string | null {
  if (value === null) return null;
  return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}% a.a.`;
}
