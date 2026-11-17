import { NAVIGATION_DATA } from './navigation.data';
import type {
  EntityTypeId,
  NavDevPanel,
  NavEntity,
  NavFlow,
  NavGroup,
  NavPage,
  NavSection,
  NavTab,
  TabId,
} from './navigation.types';

export type * from './navigation.types';

/**
 * O mapa de navegação da plataforma, tipado. A fonte é docs/plano/navegacao.json: página nova
 * entra lá primeiro (ADR 0009).
 */
export const SECTIONS: NavSection[] = NAVIGATION_DATA.sections;
export const DESKS = NAVIGATION_DATA.desks;
export const TABS: NavTab[] = NAVIGATION_DATA.tabs;
export const ENTITIES: NavEntity[] = NAVIGATION_DATA.entities;
export const FLOWS: NavFlow[] = NAVIGATION_DATA.flows;
export const DEV_PANEL: NavDevPanel = NAVIGATION_DATA.devPanel;

/** O prefixo do Painel de Desenvolvimento, que fica fora das seis seções. */
export const DEV_PANEL_PREFIX = '/desenvolvimento';

export function isDevPanelPath(pathname: string): boolean {
  return isRouteMatch(pathname, DEV_PANEL_PREFIX);
}

/** A página do Painel de Desenvolvimento para o caminho, pelo prefixo mais longo. */
export function findDevPageByPath(pathname: string): NavPage | null {
  let best: NavPage | null = null;
  for (const page of DEV_PANEL.pages) {
    if (!isRouteMatch(pathname, page.route)) continue;
    if (!best || page.route.length > best.route.length) best = page;
  }
  return best;
}

export interface LocatedPage {
  section: NavSection;
  page: NavPage;
}

/** Todas as páginas, com a seção de cada uma. */
export function allPages(): LocatedPage[] {
  return SECTIONS.flatMap((section) =>
    section.groups.flatMap((group) => group.pages.map((page) => ({ section, page })))
  );
}

/** A rota casa com o caminho por segmentos inteiros: `/inicio` não casa com `/iniciox`. */
export function isRouteMatch(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

/** A página ativa é a de prefixo mais longo da rota (estrutura-inicial.md › Navegação). */
export function findPageByPath(pathname: string): LocatedPage | null {
  let best: LocatedPage | null = null;
  for (const located of allPages()) {
    if (!isRouteMatch(pathname, located.page.route)) continue;
    if (!best || located.page.route.length > best.page.route.length) best = located;
  }
  return best;
}

/** O primeiro segmento da entrada de cada seção (`/operacao`, `/inicio`…). */
function sectionPrefix(section: NavSection): string {
  return `/${section.entryRoute.split('/')[1]}`;
}

export function findSectionByPath(pathname: string): NavSection | null {
  return (
    findPageByPath(pathname)?.section ??
    SECTIONS.find((section) => isRouteMatch(pathname, sectionPrefix(section))) ??
    null
  );
}

export type ResolvedRoute =
  | { kind: 'page'; section: NavSection; page: NavPage }
  | { kind: 'detail'; section: NavSection; page: NavPage; detailId: string };

/** Converte um molde (`/operacao/trading/comite/:id`) em expressão regular. */
function patternToRegExp(pattern: string): RegExp {
  const source = pattern
    .split('/')
    .map((segment) =>
      segment.startsWith(':') ? '([^/]+)' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    )
    .join('/');
  return new RegExp(`^${source}$`);
}

/**
 * Qual página de rascunho um endereço abre: a página exata do mapa, ou o detalhe declarado
 * nela (`detalhe` no JSON). Qualquer outro endereço não existe.
 */
export function resolveRoute(pathname: string): ResolvedRoute | null {
  for (const { section, page } of allPages()) {
    if (page.route === pathname) return { kind: 'page', section, page };
  }
  for (const { section, page } of allPages()) {
    if (!page.detailRoute) continue;
    const match = patternToRegExp(page.detailRoute).exec(pathname);
    if (match) return { kind: 'detail', section, page, detailId: decodeURIComponent(match[1]) };
  }
  return null;
}

export function findSection(id: string): NavSection | null {
  return SECTIONS.find((section) => section.id === id) ?? null;
}

/**
 * Os grupos da faixa da seção: só as páginas-mãe. A página com `parent` é visão de outra e
 * aparece na troca de visão do conteúdo, não na faixa.
 */
export function bandGroups(section: NavSection): NavGroup[] {
  return section.groups.map((group) => ({
    ...group,
    pages: group.pages.filter((page) => !page.parent),
  }));
}

/** O id que acende na faixa: o da própria página ou, se ela é visão, o da mãe. */
export function bandPageId(page: NavPage): string {
  return page.parent ?? page.id;
}

/**
 * As visões da família da página (a mãe primeiro, depois as filhas na ordem do mapa), para a
 * troca de visão no topo do conteúdo. Vazio quando a página não tem visões, ou quando as
 * visões são mesas: quem troca de mesa é o seletor de mesa da faixa.
 */
export function pageViews(page: NavPage): NavPage[] {
  const rootId = bandPageId(page);
  const family = allPages()
    .map((located) => located.page)
    .filter((item) => item.id === rootId || item.parent === rootId);
  if (family.length < 2 || family.some((item) => item.desk)) return [];
  return family;
}

/** A página da mesa (`/operacao/mesas/credito`) pela especialidade, se houver. */
export function deskPage(deskId: string | null): NavPage | null {
  if (!deskId) return null;
  return allPages().find((located) => located.page.desk === deskId)?.page ?? null;
}

export function findEntity(id: string): NavEntity | null {
  return ENTITIES.find((entity) => entity.id === id) ?? null;
}

export function findTab(id: string): NavTab | null {
  return TABS.find((tab) => tab.id === id) ?? null;
}

export function findFlow(id: string | null | undefined): NavFlow | null {
  return FLOWS.find((flow) => flow.id === id) ?? null;
}

/** As abas que existem para o tipo, na ordem fixa das sete. Aba sem conteúdo não aparece. */
export function tabsForEntity(entity: NavEntity): NavTab[] {
  return TABS.filter((tab) => entity.tabs.includes(tab.id));
}

export interface EntityHrefInput {
  entityType: EntityTypeId;
  id: string;
  tab?: TabId | string;
  /** Só para a classe: o fundo dono dela. */
  parentId?: string;
}

/** Monta o endereço de uma entidade a partir do molde do JSON (`/operacao/fundos/:id/:aba`). */
export function entityHref({ entityType, id, tab, parentId }: EntityHrefInput): string {
  const entity = findEntity(entityType);
  if (!entity) throw new Error(`Unknown entity type: ${entityType}`);
  const firstTab = entity.tabs[0];
  const route =
    entityType === 'classe'
      ? entity.route.replace(':id', parentId ?? id).replace(':classe', id)
      : entity.route.replace(':id', id);
  return route.replace(':aba', tab ?? firstTab);
}

/** A rota de lista de onde a entidade é aberta (`/operacao/fundos` para fundo). */
export function entityListPage(entityType: string): LocatedPage | null {
  return allPages().find((located) => located.page.entity === entityType) ?? null;
}
