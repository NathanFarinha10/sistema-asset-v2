import { z } from 'zod';

import { SEGMENTS } from '@shared/domain/segments';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const nullable = <T extends z.ZodTypeAny>(schema: T) =>
  schema.nullish().transform((v) => (v ?? null) as z.output<T> | null);
const positive = z.number({ message: 'Informe um número' }).positive('Tem de ser positivo');

export const tradeSchema = z
  .object({
    lado: z.enum(['compra', 'venda'], { message: 'O lado é compra ou venda' }),
    instrumento_id: nullable(z.uuid('Escolha o ativo')),
    descricao: nullable(z.string().trim().max(200)),
    segmento: nullable(z.enum(SEGMENTS, { message: 'Segmento inválido' })),
    emissor_cnpj: nullable(z.string().regex(/^\d{14}$/, 'O CNPJ do emissor tem 14 dígitos')),
    indexador: nullable(z.string().trim().max(40)),
    valor: nullable(positive),
    quantidade: nullable(positive),
    preco: nullable(positive),
    taxa: nullable(z.number().min(0).max(1000)),
    vencimento: nullable(isoDay),
    prazo_liquidez_dias: nullable(z.number().int().min(0).max(3650)),
  })
  .refine((t) => t.valor !== null || (t.quantidade !== null && t.preco !== null), {
    message: 'Informe o valor, ou a quantidade e o preço',
  })
  .refine((t) => t.instrumento_id !== null || (t.segmento !== null && Boolean(t.descricao)), {
    message: 'O ativo livre precisa de descrição e segmento',
  });

export const flowSchema = z.object({
  tipo: z.enum(['captacao', 'resgate'], { message: 'O fluxo é captação ou resgate' }),
  valor: positive,
  data: nullable(isoDay),
});

const tradesList = z.array(tradeSchema).max(50, 'No máximo 50 operações');
const flowsList = z.array(flowSchema).max(20, 'No máximo 20 fluxos');

export const contextQuerySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  data: isoDay.optional(),
});
export type ContextQuery = z.output<typeof contextQuerySchema>;

export const runBodySchema = z
  .object({
    classe_id: z.uuid('Escolha a subclasse'),
    data: nullable(isoDay),
    operacoes: tradesList.default([]),
    fluxos: flowsList.default([]),
  })
  .refine((b) => b.operacoes.length + b.fluxos.length > 0, {
    message: 'Informe ao menos uma operação ou um fluxo',
  });
export type RunBody = z.output<typeof runBodySchema>;

export const scenariosQuerySchema = z.object({ classe_id: z.uuid().optional() });
export type ScenariosQuery = z.output<typeof scenariosQuerySchema>;

export const scenarioIdParamsSchema = z.object({ id: z.uuid('Cenário inválido') });

const name = z
  .string()
  .trim()
  .min(3, 'O nome tem ao menos 3 caracteres')
  .max(120, 'O nome tem no máximo 120 caracteres');
const note = z.string().trim().max(500, 'A nota tem no máximo 500 caracteres');

export const createScenarioBodySchema = z.object({
  classe_id: z.uuid('Escolha a subclasse'),
  nome: name,
  nota: note.nullish().transform((v) => v || null),
  operacoes: tradesList.default([]),
  fluxos: flowsList.default([]),
});
export type CreateScenarioBody = z.output<typeof createScenarioBodySchema>;

export const updateScenarioBodySchema = z.object({
  nome: name.optional(),
  nota: note
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  operacoes: tradesList.optional(),
  fluxos: flowsList.optional(),
});
export type UpdateScenarioBody = z.output<typeof updateScenarioBodySchema>;
