import { apiFetch } from '@/shared/lib/api';

import {
  auditEventsResponseSchema,
  auditExportResponseSchema,
  auditOptionsResponseSchema,
  type AuditEvents,
  type AuditExport,
  type AuditOptions,
} from '../schemas/audit.schemas';

const suffix = (query: URLSearchParams) => (query.toString() ? `?${query.toString()}` : '');

export async function listAuditEvents(query: URLSearchParams): Promise<AuditEvents> {
  const body = await apiFetch<unknown>(`/management/audit/events${suffix(query)}`, {
    fallbackError: 'Não foi possível carregar a trilha de auditoria.',
  });
  return auditEventsResponseSchema.parse(body);
}

export async function exportAuditEvents(query: URLSearchParams): Promise<AuditExport> {
  const body = await apiFetch<unknown>(`/management/audit/export${suffix(query)}`, {
    fallbackError: 'Não foi possível exportar a trilha de auditoria.',
  });
  return auditExportResponseSchema.parse(body);
}

export async function getAuditOptions(): Promise<AuditOptions> {
  const body = await apiFetch<unknown>('/management/audit/options', {
    fallbackError: 'Não foi possível carregar as opções de filtro.',
  });
  return auditOptionsResponseSchema.parse(body);
}
