import { z } from 'zod';

/** Respostas de `/management/audit`, validadas na borda. */

export const AUDIT_KINDS = ['acao', 'acesso'] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];

export const AUDIT_OUTCOMES = ['ok', 'recusada', 'erro'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

const eventSchema = z.object({
  id: z.string(),
  em: z.string(),
  tipo: z.string(),
  pessoa: z
    .object({
      id: z.string().nullable(),
      nome: z.string().nullable(),
      email: z.string().nullable(),
    })
    .nullable(),
  acao: z.string(),
  resumo: z.string(),
  area: z.string().nullable(),
  area_nome: z.string().nullable(),
  entidade: z.string().nullable(),
  entidade_id: z.string().nullable(),
  resultado: z.string(),
  status: z.number().nullable(),
  ip: z.string().nullable(),
});
export type AuditEvent = z.infer<typeof eventSchema>;

export const auditEventsResponseSchema = z.object({
  eventos: z.array(eventSchema),
  total: z.number(),
  pagina: z.number(),
  por_pagina: z.number(),
});
export type AuditEvents = z.infer<typeof auditEventsResponseSchema>;

export const auditExportResponseSchema = z.object({
  eventos: z.array(eventSchema),
  total: z.number(),
  limite: z.number(),
  truncado: z.boolean(),
});
export type AuditExport = z.infer<typeof auditExportResponseSchema>;

const option = z.object({ id: z.string(), nome: z.string() });

export const auditOptionsResponseSchema = z.object({
  tipos: z.array(option),
  resultados: z.array(option),
  areas: z.array(option),
  pessoas: z.array(z.object({ id: z.string(), nome: z.string(), email: z.string().nullable() })),
});
export type AuditOptions = z.infer<typeof auditOptionsResponseSchema>;
