import { z } from 'zod';

import { RULE_KINDS, RULE_SEVERITIES, RULE_SOURCES } from '@shared/domain/complianceRules';

import { BASES, BREACH_STATUSES, PROFILES } from '../utils/policy';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const idParamsSchema = z.object({ id: z.uuid('Informe um id válido') });

export const runBodySchema = z.object({
  data: isoDay.optional(),
  /** Só este fundo; sem ele, todos os fundos. */
  fundo_id: z.uuid('Informe um id válido').optional(),
});
export type RunBody = z.output<typeof runBodySchema>;

export const listBreachesQuerySchema = z.object({
  situacao: z.enum(BREACH_STATUSES, { message: 'Situação inválida' }).optional(),
  fundo_id: z.uuid().optional(),
});
export type ListBreachesQuery = z.output<typeof listBreachesQuerySchema>;

export const exceptionBodySchema = z.object({
  motivo: z.string().trim().min(10, 'Explique em pelo menos 10 caracteres').max(2000),
  valida_ate: isoDay,
});
export type ExceptionBody = z.output<typeof exceptionBodySchema>;

export const listRulesQuerySchema = z.object({ fundo_id: z.uuid().optional() });
export type ListRulesQuery = z.output<typeof listRulesQuerySchema>;

export const ruleBodySchema = z.object({
  fundo_id: z.uuid('Escolha o fundo'),
  classe_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  nome: z.string().trim().min(3, 'Dê um nome à regra').max(160),
  tipo: z.enum(RULE_KINDS, { message: 'Escolha o tipo da regra' }),
  alvo: optionalText(60),
  limite: z
    .number({ message: 'Informe o limite em % do PL' })
    .min(0, 'O limite não pode ser negativo')
    .max(100, 'O limite é um percentual do PL, até 100'),
  severidade: z.enum(RULE_SEVERITIES, { message: 'Escolha a severidade' }),
  fonte: z.enum(RULE_SOURCES, { message: 'Escolha a fonte' }),
  clausula: z.string().trim().min(3, 'Diga o artigo ou a cláusula de onde o limite vem').max(300),
  observacao: optionalText(2000),
  vigencia_desde: isoDay,
});
export type RuleBody = z.output<typeof ruleBodySchema>;

export const endRuleBodySchema = z.object({ ate: isoDay });
export type EndRuleBody = z.output<typeof endRuleBodySchema>;

export const settingBodySchema = z.object({
  fundo_id: z.uuid('Escolha o fundo'),
  base: z.enum(BASES, { message: 'Escolha a base da avaliação' }),
  perfil: z.enum(PROFILES, { message: 'Escolha o perfil' }),
  nota: z.string().trim().min(5, 'Diga de onde vem a decisão').max(1000),
  vigencia_desde: isoDay,
});
export type SettingBody = z.output<typeof settingBodySchema>;
