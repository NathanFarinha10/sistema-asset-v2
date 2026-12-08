import { canSeePage, type PageOverrides } from '@/modules/management/auth';
import type { Role } from '@/modules/management/auth';
import { SECTIONS } from '@/shared/config/navigation';

import type { AccessPolicy } from '../schemas/access.schemas';

/**
 * A matriz de acesso, em funções puras: o que cada papel edita (capacidades) e vê (páginas),
 * com o padrão do código e o ajuste do Administrador por cima. Só dá forma ao que a API devolve.
 */

/** "lançar boleta" → "Lançar boleta": a API manda o nome em minúsculas, para caber em frase. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** O estado de uma célula: o que vale, o que o código daria e se o Administrador mudou. */
export interface CellState {
  on: boolean;
  byDefault: boolean;
  /** Difere do padrão: ajuste do Administrador. */
  adjusted: boolean;
}

const cell = (on: boolean, byDefault: boolean): CellState => ({
  on,
  byDefault,
  adjusted: on !== byDefault,
});

/** A capacidade para o papel, pela matriz que a API devolveu. */
export function capabilityCell(
  policy: AccessPolicy,
  capabilityId: string,
  role: string
): CellState {
  const item = policy.capacidades.find((capability) => capability.id === capabilityId);
  if (!item) return cell(false, false);
  return cell(item.atual.includes(role), item.padrao.includes(role));
}

/** O que o Administrador ajustou nas páginas do papel. */
export function pageOverridesOf(policy: AccessPolicy, role: string): PageOverrides {
  const rows = policy.paginas.filter((page) => page.papel === role);
  return {
    visible: rows.filter((page) => page.visivel).map((page) => page.pagina_id),
    hidden: rows.filter((page) => !page.visivel).map((page) => page.pagina_id),
  };
}

/** A página para o papel: o que vale e o padrão (sem ajuste). */
export function pageCell(policy: AccessPolicy, pageId: string, role: Role): CellState {
  return cell(canSeePage(role, pageId, pageOverridesOf(policy, role)), canSeePage(role, pageId));
}

/** Ajuste a gravar: igual ao padrão não se grava (`null` restaura). */
export const adjustmentFor = (wanted: boolean, byDefault: boolean): boolean | null =>
  wanted === byDefault ? null : wanted;

/** As páginas da barra, por seção: só as páginas-mãe; a visão segue a da mãe. */
export function pageSections() {
  return SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    pages: section.groups.flatMap((group) =>
      group.pages.filter((page) => !page.parent).map((page) => ({ id: page.id, label: page.label }))
    ),
  })).filter((section) => section.pages.length > 0);
}

/** Papéis com algum ajuste (de capacidade ou de página): os que "restaurar" ainda muda. */
export function adjustedRoles(policy: AccessPolicy): string[] {
  const roles = new Set<string>();
  for (const capability of policy.capacidades) {
    for (const role of policy.papeis) {
      if (capability.atual.includes(role.nome) !== capability.padrao.includes(role.nome)) {
        roles.add(role.nome);
      }
    }
  }
  for (const page of policy.paginas) roles.add(page.papel);
  return policy.papeis.map((role) => role.nome).filter((name) => roles.has(name));
}
