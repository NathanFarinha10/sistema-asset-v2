import { z } from 'zod';

/**
 * As abas da ficha do fundo no painel (`?ficha=`), pedido do usuário de 16/11/2026. Em 27/11/2026
 * a aba Fontes saiu e entrou a aba Documentos.
 */
export const FUND_RECORD_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'classes', label: 'Subclasses' },
  { id: 'taxas', label: 'Taxas e prazos' },
  { id: 'ficha', label: 'Ficha completa' },
  { id: 'contas', label: 'Contas' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type FundRecordTab = (typeof FUND_RECORD_TABS)[number]['id'];

/**
 * Estado da lista de fundos na URL: `?fundo=` (painel aberto) e `?ficha=` (a aba da ficha; trocar
 * de fundo volta para o resumo). A lista não tem busca nem filtro (27/11/2026).
 */
export interface FundListState {
  openId: string | null;
  tab: FundRecordTab;
  /** ?novo_da_estruturacao=: abre o Novo fundo preenchido com um fundo em estruturação. */
  fromStructuring: string | null;
}

const uuidSchema = z.uuid();
const tabSchema = z.enum(
  FUND_RECORD_TABS.map((tab) => tab.id) as [FundRecordTab, ...FundRecordTab[]]
);

/** Valor inválido na URL é ignorado. */
export function parseFundListState(params: Pick<URLSearchParams, 'get'>): FundListState {
  const openId = uuidSchema.safeParse(params.get('fundo'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  const fromStructuring = uuidSchema.safeParse(params.get('novo_da_estruturacao'));
  return {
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
  if (change.openId !== undefined) {
    set('fundo', change.openId);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  if (change.fromStructuring !== undefined) set('novo_da_estruturacao', change.fromStructuring);
  return next;
}

/** O que vai para a API: só a data de referência e a de conhecimento. */
export function toFundApiQuery(context: {
  referenceDate: string | null;
  knownAt: string | null;
}): URLSearchParams {
  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  return query;
}

/** Taxa em % ao ano, como a ficha guarda (1 → "1,00% a.a."). */
export function formatFee(value: number | null): string | null {
  if (value === null) return null;
  return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}% a.a.`;
}
