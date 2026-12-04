import { z } from 'zod';

/** As abas da ficha do prestador (`?ficha=`). */
export const PROVIDER_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'contatos', label: 'Contatos' },
  { id: 'contratos', label: 'Contratos' },
  { id: 'fundos', label: 'Fundos atendidos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type ProviderTab = (typeof PROVIDER_TABS)[number]['id'];

/**
 * Estado da lista de prestadores na URL: `?prestador=` (o CNPJ, só dígitos, do painel aberto) e
 * `?ficha=` (a aba; trocar de prestador volta para o resumo). A lista não tem busca nem filtro:
 * são poucos prestadores.
 */
export interface ProviderListState {
  openCnpj: string | null;
  tab: ProviderTab;
}

const cnpjSchema = z.string().regex(/^\d{14}$/);
const tabSchema = z.enum(PROVIDER_TABS.map((tab) => tab.id) as [ProviderTab, ...ProviderTab[]]);

/** Valor inválido na URL é ignorado. */
export function parseProviderListState(params: Pick<URLSearchParams, 'get'>): ProviderListState {
  const openCnpj = cnpjSchema.safeParse(params.get('prestador'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  return {
    openCnpj: openCnpj.success ? openCnpj.data : null,
    tab: tab.success ? tab.data : 'resumo',
  };
}

export function withProviderListState(
  current: URLSearchParams,
  change: Partial<ProviderListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.openCnpj !== undefined) {
    set('prestador', change.openCnpj);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  return next;
}
