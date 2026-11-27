import { z } from 'zod';

/** As abas da ficha da gestora (`?ficha=`): só as que se aplicam a uma gestora. */
export const MANAGER_TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'responsaveis', label: 'Responsáveis' },
  { id: 'fundos', label: 'Fundos geridos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historico', label: 'Histórico' },
] as const;
export type ManagerTab = (typeof MANAGER_TABS)[number]['id'];

/**
 * Estado da lista de gestoras na URL: `?gestora=` (painel aberto) e `?ficha=` (a aba; trocar de
 * gestora volta para o resumo). A lista não tem busca nem filtro: são sempre poucas gestoras.
 */
export interface ManagerListState {
  openId: string | null;
  tab: ManagerTab;
}

const uuidSchema = z.uuid();
const tabSchema = z.enum(MANAGER_TABS.map((tab) => tab.id) as [ManagerTab, ...ManagerTab[]]);

/** Valor inválido na URL é ignorado. */
export function parseManagerListState(params: Pick<URLSearchParams, 'get'>): ManagerListState {
  const openId = uuidSchema.safeParse(params.get('gestora'));
  const tab = tabSchema.safeParse(params.get('ficha'));
  return {
    openId: openId.success ? openId.data : null,
    tab: tab.success ? tab.data : 'resumo',
  };
}

export function withManagerListState(
  current: URLSearchParams,
  change: Partial<ManagerListState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
  };
  if (change.openId !== undefined) {
    set('gestora', change.openId);
    next.delete('ficha');
  }
  if (change.tab !== undefined) set('ficha', change.tab === 'resumo' ? null : change.tab);
  return next;
}
