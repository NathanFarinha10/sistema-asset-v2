import { allPages, SECTIONS, type NavSection, type SectionId } from '@/shared/config/navigation';

import { ROLE_NAMES, type Role } from './types/auth.types';

/**
 * Quem vê cada página (arquitetura de páginas › Acesso). O padrão mora aqui: a seção diz quais
 * papéis a veem e, onde a página é mais restrita que a seção, `PAGE_ROLES` manda. Por cima do
 * padrão vêm os ajustes do Administrador por papel (`PageOverrides`, guardados pela API).
 *
 * Esconder é só da tela: a página some do menu e da busca e abre como restrita. A API de leitura
 * não muda; o escopo (fundos e mesas) filtra o conteúdo depois, na API.
 */

const ALL_ROLES: Role[] = [...ROLE_NAMES];

const SECTION_ROLES: Record<SectionId, Role[]> = {
  dashboard: ALL_ROLES,
  atividades: ALL_ROLES,
  cadastro: ALL_ROLES,
  oportunidades: [
    'Administrador',
    'Diretor de gestão',
    'Gestor de portfólio',
    'Analista de investimentos',
    'Comercial e RI',
  ],
  operacao: ALL_ROLES,
  gestao: ['Administrador', 'Diretor de gestão'],
};

/** Onde a página é mais restrita que a seção: o id do mapa de navegação → papéis. */
const PAGE_ROLES: Record<string, Role[]> = {
  usuarios: ['Administrador'],
  auditoria: ['Administrador', 'Diretor de risco e compliance'],
  'pessoas-org': ['Administrador', 'Diretor de gestão'],
};

/** O Administrador vê tudo e não se edita; os demais papéis seguem o padrão e os ajustes. */
export const LOCKED_ROLES: readonly Role[] = ['Administrador', 'Desenvolvimento'];

/** O que o Administrador ajustou para um papel: páginas que passou a ver e que deixou de ver. */
export interface PageOverrides {
  visible: readonly string[];
  hidden: readonly string[];
}

export const NO_PAGE_OVERRIDES: PageOverrides = { visible: [], hidden: [] };

/** A página que manda na visibilidade: a visão herda a da página-mãe. */
function rootPageId(pageId: string): string {
  const located = allPages().find((item) => item.page.id === pageId);
  return located?.page.parent ?? pageId;
}

/** Os papéis que veem a página por padrão. */
export function defaultPageRoles(sectionId: SectionId, pageId: string): readonly Role[] {
  return PAGE_ROLES[pageId] ?? SECTION_ROLES[sectionId];
}

/** O papel vê a página: o ajuste do Administrador, se houver, senão o padrão. */
export function canSeePage(
  role: Role,
  pageId: string,
  overrides: PageOverrides = NO_PAGE_OVERRIDES
): boolean {
  if (role === 'Administrador') return true;
  const root = rootPageId(pageId);
  if (overrides.hidden.includes(root)) return false;
  if (overrides.visible.includes(root)) return true;
  const located = allPages().find((item) => item.page.id === root);
  if (!located) return false;
  return defaultPageRoles(located.section.id as SectionId, root).includes(role);
}

/** A seção aparece quando o papel vê ao menos uma das páginas dela. */
export function canAccessSection(
  role: Role,
  section: SectionId,
  overrides: PageOverrides = NO_PAGE_OVERRIDES
): boolean {
  return allPages().some(
    (item) =>
      item.section.id === section && !item.page.parent && canSeePage(role, item.page.id, overrides)
  );
}

/** Os ids de toda página (visões incluídas) que o papel não vê. */
export function hiddenPageIds(role: Role, overrides: PageOverrides = NO_PAGE_OVERRIDES): string[] {
  return allPages()
    .filter((item) => !canSeePage(role, item.page.id, overrides))
    .map((item) => item.page.id);
}

/**
 * Para onde a seção leva: a entrada dela, ou a primeira página que o papel vê quando a entrada
 * está escondida. Nulo quando não vê nenhuma.
 */
export function sectionEntryRoute(
  role: Role,
  section: NavSection,
  overrides: PageOverrides = NO_PAGE_OVERRIDES
): string | null {
  const pages = allPages().filter((item) => item.section.id === section.id && !item.page.parent);
  const entry = pages.find((item) => item.page.route === section.entryRoute);
  if (entry && canSeePage(role, entry.page.id, overrides)) return section.entryRoute;
  return pages.find((item) => canSeePage(role, item.page.id, overrides))?.page.route ?? null;
}

/** As seções que o papel vê, na ordem fixa, cada uma com a rota de entrada. */
export function visibleSections(
  role: Role,
  overrides: PageOverrides = NO_PAGE_OVERRIDES
): { id: string; entryRoute: string }[] {
  return SECTIONS.flatMap((section) => {
    const entryRoute = sectionEntryRoute(role, section, overrides);
    return entryRoute ? [{ id: section.id, entryRoute }] : [];
  });
}

/**
 * O Painel de Desenvolvimento (ADR 0009, adendo de 16/11/2026): entra quem tem o papel
 * Desenvolvimento entre os seus, seja qual for o papel ativo, para o desenvolvedor não precisar
 * trocar de perfil. Os demais veem "Você não tem permissão de acesso".
 */
export function canAccessDevPanel(roles: readonly Role[]): boolean {
  return roles.includes('Desenvolvimento');
}
