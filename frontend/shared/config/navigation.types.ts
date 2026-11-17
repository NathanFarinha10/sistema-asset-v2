/** Tipos do mapa de navegação (docs/plano/navegacao.json, ADR 0009). */

export type SectionId =
  'dashboard' | 'atividades' | 'cadastro' | 'oportunidades' | 'operacao' | 'gestao';

export type EntityTypeId =
  'gestora' | 'fundo' | 'classe' | 'ativo' | 'lastro' | 'emissor' | 'portfolio' | 'cotista';

export type TabId =
  'panorama' | 'carteira' | 'analise' | 'resultados' | 'risco' | 'governanca' | 'cadastro';

export interface NavTool {
  label: string;
  route: string;
}

export interface NavPage {
  id: string;
  label: string;
  route: string;
  question: string;
  content?: string;
  actions: string[];
  comingSoon?: boolean;
  /** A lista abre as páginas deste tipo de entidade. */
  entity?: string;
  /** Página de mesa: só aparece na faixa com essa mesa escolhida (ou com todas). */
  desk?: string;
  /**
   * Visão de outra página (o id da mãe): não aparece na faixa; a mãe acende por ela e o topo
   * do conteúdo mostra a troca de visão.
   */
  parent?: string;
  /** O nome da página na faixa, quando ela reúne visões ("Eventos e Preços"). */
  bandLabel?: string;
  detailRoute?: string;
  tools?: NavTool[];
}

export interface NavGroup {
  label: string | null;
  pages: NavPage[];
}

export interface NavSection {
  id: string;
  label: string;
  icon: string;
  description: string;
  domain: string | null;
  entryRoute: string;
  hasDeskSelector: boolean;
  hasReferenceDate: boolean;
  groups: NavGroup[];
}

export interface NavTab {
  id: string;
  label: string;
  question: string;
}

export interface NavDesk {
  id: string;
  label: string;
}

export interface NavEntity {
  id: string;
  label: string;
  route: string;
  shortRoute?: string;
  tabs: string[];
  subTabs: Record<string, string[]>;
}

export interface NavFlow {
  id: string;
  label: string;
  steps: string[];
}

/** O Painel de Desenvolvimento: fora das seis seções e da barra lateral (ADR 0009, adendo). */
export interface NavDevPanel {
  label: string;
  entryRoute: string;
  pages: NavPage[];
}

export interface NavigationData {
  version: string;
  tabs: NavTab[];
  desks: NavDesk[];
  sections: NavSection[];
  entities: NavEntity[];
  devPanel: NavDevPanel;
  flows: NavFlow[];
  routesOutsideSidebar: { route: string; label: string }[];
}
