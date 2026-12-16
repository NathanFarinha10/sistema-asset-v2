import { z } from 'zod';

import { VIABILITY_METHODOLOGIES } from '../utils/viabilityEngine';

/**
 * O contrato da simulação de viabilidade (`premissas`), em português, como a API recebe e como
 * a versão grava. O motor trabalha com os mesmos campos em inglês (`utils/assumptionsMapping`).
 */

const num = (label: string, min = 0, max = 1_000_000_000_000) =>
  z
    .number({ message: `${label}: informe um número` })
    .min(min, `${label}: o mínimo é ${min}`)
    .max(max, `${label}: o máximo é ${max}`);

const id = z.string().trim().min(1).max(40);

export const classSchema = z.object({
  id,
  nome: z.string().trim().min(1, 'Dê um nome à subclasse').max(80),
  tipo: z.enum(['senior', 'mezanino', 'subordinada', 'unica'], {
    message: 'Tipo de subclasse inválido',
  }),
  indice: z.enum(['CDI', 'IPCA', 'PRE'], { message: 'Índice inválido' }),
  spread: num('Spread da subclasse', -100, 100),
  capital_inicial: num('Capital inicial'),
  captacao_mensal: num('Captação mensal'),
  meses_de_captacao: z.number().int().min(0).max(600),
});

export const assetSchema = z.object({
  id,
  nome: z.string().trim().min(1, 'Dê um nome ao ativo').max(80),
  peso: num('Peso do ativo', 0, 1_000_000),
  rendimento: z.enum(['cdi_mais', 'ipca_mais', 'pre'], { message: 'Rendimento inválido' }),
  spread: num('Spread do ativo', -100, 1000),
  perda_aa: num('Perda a.a.', 0, 100),
});

export const premissasSchema = z
  .object({
    tipo: z.enum(['FIDC', 'FII'], { message: 'Tipo de fundo inválido' }),
    horizonte_meses: z.number().int().min(1, 'O horizonte é de ao menos 1 mês').max(360),
    data_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD'),
    classes: z.array(classSchema).min(1, 'O fundo tem ao menos uma subclasse').max(10),
    cdi_aa: num('CDI', -10, 100),
    ipca_aa: num('IPCA', -10, 100),
    ativos: z.array(assetSchema).max(30),
    alocacao_pct: num('Alocação', 0, 100),
    caixa_pct_cdi: num('Rendimento do caixa', 0, 200),
    valorizacao_aa: num('Valorização', -100, 100),
    taxa_administracao_aa: num('Taxa de administração', 0, 100),
    taxa_gestao_aa: num('Taxa de gestão', 0, 100),
    taxa_custodia_aa: num('Taxa de custódia', 0, 100),
    taxa_performance_pct: num('Taxa de performance', 0, 100),
    indice_performance: z.enum(['CDI', 'IPCA', 'PRE', 'nenhum']),
    custo_auditoria_mes: num('Custo de auditoria'),
    custo_outros_mes: num('Outros custos'),
    custo_estruturacao: num('Custo de estruturação'),
    distribui_mensalmente: z.boolean(),
    percentual_distribuido: num('Percentual distribuído', 0, 100),
  })
  .refine((p) => new Set(p.classes.map((c) => c.id)).size === p.classes.length, {
    message: 'Duas subclasses com o mesmo id',
  });
export type Premissas = z.output<typeof premissasSchema>;

const methodology = z.enum(VIABILITY_METHODOLOGIES, { message: 'Metodologia inválida' }).optional();

export const runBodySchema = z.object({ premissas: premissasSchema, metodologia: methodology });
export type RunBody = z.output<typeof runBodySchema>;

export const createSimulationBodySchema = z.object({
  nome: z.string().trim().min(1, 'Dê um nome à simulação').max(120),
  premissas: premissasSchema,
  metodologia: methodology,
  nota: z.string().trim().max(1000).optional(),
});
export type CreateSimulationBody = z.output<typeof createSimulationBodySchema>;

export const saveVersionBodySchema = z.object({
  premissas: premissasSchema,
  metodologia: methodology,
  nota: z.string().trim().max(1000).optional(),
});
export type SaveVersionBody = z.output<typeof saveVersionBodySchema>;

export const simulationIdParamsSchema = z.object({
  id: z.uuid('Informe um id de simulação válido'),
});
export const versionParamsSchema = z.object({
  id: z.uuid('Informe um id de simulação válido'),
  numero: z.coerce.number().int().min(1),
});

export const listSimulationsQuerySchema = z.object({
  arquivadas: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const defaultsQuerySchema = z.object({
  tipo: z.enum(['FIDC', 'FII'], { message: 'Tipo de fundo inválido' }),
});
