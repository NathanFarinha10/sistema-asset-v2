import type { UserStatus } from '../schemas/users.schemas';

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  BLOCKED: 'Bloqueado',
};

/**
 * As áreas de equipe, cada uma com a sua fila em Atividades (divisão de 26/11/2026: as mesas
 * viraram etiqueta). Espelho de `backend/src/shared/domain/areas.ts`; a API recusa área que não
 * esteja lá.
 */
export const WORK_AREAS = [
  { slug: 'analise', label: 'Análise' },
  { slug: 'monitoramento', label: 'Monitoramento' },
  { slug: 'gestao', label: 'Gestão' },
  { slug: 'backoffice', label: 'Backoffice' },
] as const;

export const areaLabel = (slug: string) => WORK_AREAS.find((a) => a.slug === slug)?.label ?? slug;
