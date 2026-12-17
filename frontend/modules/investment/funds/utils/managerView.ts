import type { HouseOverview } from '../schemas/house.schemas';

/** A chave da gestora na URL e na API: o CNPJ (14 dígitos) ou "não informada". */
const MANAGER_KEY = /^(\d{14}|nao_informada)$/;
export const UNKNOWN_MANAGER = 'nao_informada';
export const isManagerKey = (value: string): boolean => MANAGER_KEY.test(value);

/**
 * As abas da página da gestora que já têm conteúdo (a aba sem conteúdo não aparece): Panorama
 * (os números e a composição do AUM da gestora), Carteira (os fundos que ela gere), Governança
 * (a Agenda dos eventos e o Histórico dos documentos) e Cadastro (a ficha resumida).
 */
export const MANAGER_TABS = ['panorama', 'carteira', 'governanca', 'cadastro'] as const;
export type ManagerTab = (typeof MANAGER_TABS)[number];
export const isManagerTab = (value: string): value is ManagerTab =>
  (MANAGER_TABS as readonly string[]).includes(value);

/**
 * Os nomes que a gestora lê nas abas. Os do modelo de sete abas valem para as outras entidades:
 * aqui a Carteira são os "Fundos Geridos".
 */
export const MANAGER_TAB_LABELS: Partial<Record<ManagerTab, string>> = {
  carteira: 'Fundos Geridos',
};

/** As sub-abas da Governança da gestora: o que vem a vencer e o que já aconteceu. */
export const MANAGER_SUB_TABS = { governanca: ['agenda', 'historico'] } as const;
export const MANAGER_SUB_TAB_LABELS: Record<string, string> = {
  agenda: 'Agenda',
  historico: 'Histórico',
};
export const managerSubTabs = (tab: string): readonly string[] =>
  (MANAGER_SUB_TABS as Record<string, readonly string[]>)[tab] ?? [];
export const defaultManagerSubTab = (tab: string): string | undefined => managerSubTabs(tab)[0];
export const isManagerSubTab = (tab: string, sub: string | undefined): boolean =>
  sub !== undefined && managerSubTabs(tab).includes(sub);

/**
 * Cadastro e documentos são de quem tem CNPJ: a "gestora não informada" é só um agrupamento de
 * fundos.
 */
export const tabsOfManager = (key: string): ManagerTab[] =>
  key === UNKNOWN_MANAGER
    ? MANAGER_TABS.filter((tab) => tab !== 'cadastro' && tab !== 'governanca')
    : [...MANAGER_TABS];

/** A fatia da gestora no AUM Total da casa (%), a partir das gestoras da própria resposta. */
export function managerShare(managers: HouseOverview['gestoras'], key: string): number | null {
  const mine = managers.find((m) => m.chave === key);
  const total = managers.reduce((sum, m) => sum + m.aum, 0);
  if (!mine || total <= 0) return null;
  return (mine.aum / total) * 100;
}

export const MANAGER_STATUS_LABELS: Record<string, string> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  encerrada: 'Encerrada',
};

export const MANAGER_CATEGORY_LABELS: Record<string, string> = {
  gestor_de_recursos: 'Gestor de recursos',
  administrador_fiduciario: 'Administrador fiduciário',
  gestor_e_administrador: 'Gestor de recursos e administrador fiduciário',
};

export const MANAGER_ISSUE_LABELS: Record<string, string> = {
  sem_codigo_cvm: 'Sem código CVM',
  sem_diretor_gestao: 'Sem diretor de gestão',
  sem_diretor_compliance: 'Sem diretor de compliance',
  sem_diretor_risco: 'Sem diretor de risco',
  documento_vencido: 'Documento vencido',
  documento_a_vencer: 'Documento a vencer',
};
