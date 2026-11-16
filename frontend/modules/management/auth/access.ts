import type { SectionId } from '@/shared/config/navigation';

import { ROLE_NAMES, type Role } from './types/auth.types';

/**
 * Quem vê cada seção da barra lateral (arquitetura de páginas › Acesso). As seções
 * são as do `shared/config/navigation.ts`; aqui mora só a regra de visibilidade.
 * O escopo (fundos e mesas) filtra o conteúdo depois, na API.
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

export function canAccessSection(role: Role, section: SectionId): boolean {
  return SECTION_ROLES[section].includes(role);
}

/**
 * O Painel de Desenvolvimento (ADR 0009, adendo de 16/11/2026): entra quem tem o papel
 * Desenvolvimento entre os seus, seja qual for o papel ativo, para o desenvolvedor não precisar
 * trocar de perfil. Os demais veem "Você não tem permissão de acesso".
 */
export function canAccessDevPanel(roles: readonly Role[]): boolean {
  return roles.includes('Desenvolvimento');
}
