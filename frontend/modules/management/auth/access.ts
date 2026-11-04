import type { SectionId } from '@/shared/config/navigation';

import type { Role } from './types/auth.types';

/**
 * Quem vê cada seção da barra lateral (arquitetura de páginas › Acesso). As seções
 * são as do `shared/config/navigation.ts`; aqui mora só a regra de visibilidade.
 * O escopo (fundos e mesas) filtra o conteúdo depois, na API.
 */

const ALL_ROLES: Role[] = ['Administrador', 'Gestão', 'Mesa', 'Risco e compliance', 'Backoffice'];

const SECTION_ROLES: Record<SectionId, Role[]> = {
  dashboard: ALL_ROLES,
  atividades: ALL_ROLES,
  cadastro: ALL_ROLES,
  oportunidades: ['Administrador', 'Gestão', 'Mesa'],
  operacao: ALL_ROLES,
  gestao: ['Administrador', 'Gestão'],
};

export function canAccessSection(role: Role, section: SectionId): boolean {
  return SECTION_ROLES[section].includes(role);
}
