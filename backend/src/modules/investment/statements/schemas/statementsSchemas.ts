import { z } from 'zod';

import { AUTO_SOURCES, GRANULARITIES, LINE_KINDS, STATEMENT_KINDS } from '../utils/statements';

const uuid = z.uuid('Informe um id válido');
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a competência no formato AAAA-MM');

export const idParamsSchema = z.object({ id: uuid });
export const classParamsSchema = z.object({ classId: uuid });
export const classPeriodParamsSchema = z.object({ classId: uuid, competencia: period });

/** Uma linha de modelo, no contrato em português. */
const templateLine = z.object({
  demonstracao: z.enum(STATEMENT_KINDS),
  secao: z.string().trim().min(1, 'Dê um nome à seção').max(120),
  codigo: z.string().trim().max(40).nullable().optional(),
  rotulo: z.string().trim().min(1, 'Dê um nome à linha').max(200),
  tipo: z.enum(LINE_KINDS),
  sinal: z.union([z.literal(1), z.literal(-1)], { message: 'O sinal é +1 ou −1' }),
  fonte_automatica: z.enum(AUTO_SOURCES).nullable().optional(),
});
export type TemplateLineBody = z.output<typeof templateLine>;

const templateLines = z
  .array(templateLine)
  .min(1, 'O modelo precisa de ao menos uma linha')
  .max(400);

export const templateBodySchema = z.object({
  nome: z.string().trim().min(3, 'Dê um nome ao modelo').max(120),
  descricao: z.string().trim().max(500).nullable().optional(),
  linhas: templateLines,
});
export type TemplateBody = z.output<typeof templateBodySchema>;

/** Um modelo novo pode nascer da cópia de outro: sem `linhas`, vale `copiar_de`. */
export const createTemplateBodySchema = z
  .object({
    nome: z.string().trim().min(3, 'Dê um nome ao modelo').max(120),
    descricao: z.string().trim().max(500).nullable().optional(),
    copiar_de: uuid.optional(),
    linhas: templateLines.optional(),
  })
  .refine((v) => v.copiar_de !== undefined || v.linhas !== undefined, {
    message: 'Informe as linhas do modelo ou o modelo a copiar',
    path: ['linhas'],
  });
export type CreateTemplateBody = z.output<typeof createTemplateBodySchema>;

export const assignmentBodySchema = z.object({ modelo_id: uuid });
export type AssignmentBody = z.output<typeof assignmentBodySchema>;

export const startEntryBodySchema = z.object({ competencia: period });
export type StartEntryBody = z.output<typeof startEntryBodySchema>;

export const saveLinesBodySchema = z.object({
  linhas: z
    .array(
      z.object({
        id: uuid,
        valor: z.number({ message: 'O valor é um número' }).finite().min(-1e15).max(1e15),
        nota: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1, 'Informe ao menos uma linha')
    .max(400),
});
export type SaveLinesBody = z.output<typeof saveLinesBodySchema>;

export const reopenBodySchema = z.object({
  motivo: z.string().trim().min(5, 'Diga por que reabre a apuração').max(500),
});
export type ReopenBody = z.output<typeof reopenBodySchema>;

export const consolidationQuerySchema = z.object({
  granularidade: z.enum(GRANULARITIES).default('trimestral'),
  ano: z.coerce.number().int().min(2000).max(2100),
});
export type ConsolidationQuery = z.output<typeof consolidationQuerySchema>;
