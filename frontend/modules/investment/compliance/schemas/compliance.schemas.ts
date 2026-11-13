import { z } from 'zod';

/** Respostas e formulários de `/investment/compliance` (pacote controle). */

export const RULE_SEVERITIES = ['alerta', 'bloqueante'] as const;
export const RULE_DIRECTIONS = ['max', 'min'] as const;
export const RULE_STATUSES = ['ok', 'rompida', 'nao_se_aplica'] as const;
export const BREACH_STATUSES = ['aberto', 'excecao', 'resolvido'] as const;
export const BREACH_EVENT_TYPES = [
  'aberto',
  'atualizado',
  'pedido_de_excecao',
  'excecao_aprovada',
  'excecao_vencida',
  'resolvido',
] as const;

export type RuleSeverity = (typeof RULE_SEVERITIES)[number];
export type RuleDirection = (typeof RULE_DIRECTIONS)[number];
export type RuleStatus = (typeof RULE_STATUSES)[number];
export type BreachStatus = (typeof BREACH_STATUSES)[number];
export type BreachEventType = (typeof BREACH_EVENT_TYPES)[number];

const option = z.object({ id: z.string(), nome: z.string() });
export type Option = z.infer<typeof option>;

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string(),
  selo: z.string(),
});
export type ComplianceMetric = z.infer<typeof metric>;

/** O alvo da regra chega como texto ou número (as maiores N); nada ou nulo = sem alvo. */
const target = z.union([z.string(), z.number()]).nullish();

const composition = z.object({ nome: z.string(), valor: z.number(), pct: z.number() });
export type RuleComposition = z.infer<typeof composition>;

const ruleResult = z.object({
  regra_id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  alvo: target,
  limite: z.number(),
  direcao: z.enum(RULE_DIRECTIONS),
  severidade: z.enum(RULE_SEVERITIES),
  fonte: z.string(),
  fonte_nome: z.string(),
  clausula: z.string().nullish(),
  modelo: z.boolean(),
  valor: z.number().nullable(),
  situacao: z.enum(RULE_STATUSES),
  composicao: z.array(composition).default([]),
  mede_securitizadora: z.boolean().default(false),
});
export type RuleResult = z.infer<typeof ruleResult>;

const portfolioRead = z.object({
  classe_id: z.string(),
  classe: z.string().nullish(),
  carteira_id: z.string(),
  data: z.string(),
  fonte: z.string(),
  pl: z.number(),
  linhas: z.number(),
});
export type PortfolioRead = z.infer<typeof portfolioRead>;

const warning = z.object({
  tipo: z.string(),
  texto: z.string(),
  quantidade: z.number().nullish(),
  valor: z.number().nullish(),
});
export type ComplianceWarning = z.infer<typeof warning>;

const lastRun = z.object({
  id: z.string(),
  data: z.string(),
  data_da_carteira: z.string().nullable(),
  em: z.string(),
  pl: z.number().nullable(),
  rompidas: z.number(),
  bloqueantes: z.number(),
  resultado: z.object({
    perfil_sugerido: z.boolean().optional(),
    carteiras: z.array(portfolioRead).default([]),
    regras: z.array(ruleResult).default([]),
    avisos: z.array(warning).default([]),
  }),
});
export type LastRun = z.infer<typeof lastRun>;

const baseRow = z.object({
  base_id: z.string(),
  fundo_id: z.string(),
  fundo: z.string().nullable(),
  classe_id: z.string().nullable(),
  classe: z.string().nullable(),
  base: z.string(),
  perfil: z.string(),
  perfil_nome: z.string(),
  perfil_sugerido: z.boolean(),
  ultima_execucao: lastRun.nullable(),
  abertos: z.number(),
  com_excecao: z.number(),
  fora_desde: z.string().nullable(),
});
export type BaseRow = z.infer<typeof baseRow>;

export const overviewResponseSchema = z.object({
  enquadramento: z.object({
    versao: z.string(),
    tolerancia_pp: z.number(),
    perfis: z.array(option),
    bases: z.array(option),
    tipos_de_regra: z.array(option),
    fontes: z.array(option),
    segmentos: z.array(option),
    metricas: z.array(metric),
    linhas: z.array(baseRow),
  }),
});
export type ComplianceOverview = z.infer<typeof overviewResponseSchema>['enquadramento'];

export const runResultSchema = z.object({
  data: z.string(),
  avaliadas: z.number(),
  sem_carteira: z.number(),
  novos: z.number(),
  mantidos: z.number(),
  resolvidos: z.number(),
});
export type RunResult = z.infer<typeof runResultSchema>;

const breachRow = z.object({
  id: z.string(),
  base_id: z.string(),
  fundo_id: z.string(),
  fundo: z.string().nullable(),
  classe_id: z.string().nullable(),
  classe: z.string().nullable(),
  regra_id: z.string(),
  regra: z.string(),
  tipo: z.string(),
  tipo_nome: z.string(),
  alvo: target,
  severidade: z.enum(RULE_SEVERITIES),
  fonte: z.string(),
  fonte_nome: z.string(),
  limite: z.number(),
  direcao: z.enum(RULE_DIRECTIONS),
  valor: z.number().nullable(),
  desde: z.string(),
  ate: z.string(),
  situacao: z.enum(BREACH_STATUSES),
  situacao_nome: z.string(),
  excecao_ate: z.string().nullable(),
  excecao_motivo: z.string().nullable(),
  pedido_de_excecao_id: z.string().nullable(),
  aberto_em: z.string(),
  fechado_em: z.string().nullable(),
});
export type Breach = z.infer<typeof breachRow>;

export const breachesResponseSchema = z.object({ rompimentos: z.array(breachRow) });

const historyEvent = z.object({
  tipo: z.enum(BREACH_EVENT_TYPES),
  nota: z.string().nullable(),
  dados: z.unknown(),
  por: z.string().nullable(),
  em: z.string(),
});
export type BreachEvent = z.infer<typeof historyEvent>;

const breachDetail = breachRow.extend({
  detalhes: z.unknown(),
  excecao_pedida_por: z.string().nullable(),
  fechado_por: z.string().nullable(),
  nota_do_fechamento: z.string().nullable(),
  historico: z.array(historyEvent),
});
export type BreachDetail = z.infer<typeof breachDetail>;

export const breachDetailResponseSchema = z.object({ rompimento: breachDetail });

/** `detalhes` do rompimento: as chaves da composição foram gravadas em inglês. */
export const breachDetailsSchema = z.looseObject({
  composicao: z
    .array(z.object({ label: z.string(), value: z.number(), pct: z.number() }))
    .optional(),
  clausula: z.string().nullish(),
  modelo: z.boolean().nullish(),
  mede_securitizadora: z.boolean().nullish(),
});
export type BreachDetails = z.infer<typeof breachDetailsSchema>;

export const exceptionResponseSchema = z.object({ pedido_id: z.string() });

const ruleRow = z.object({
  id: z.string(),
  fundo_id: z.string(),
  fundo: z.string().nullable(),
  classe_id: z.string().nullable(),
  classe: z.string().nullable(),
  nome: z.string(),
  tipo: z.string(),
  tipo_nome: z.string(),
  alvo: target,
  limite: z.number(),
  direcao: z.enum(RULE_DIRECTIONS),
  severidade: z.enum(RULE_SEVERITIES),
  fonte: z.string(),
  fonte_nome: z.string(),
  clausula: z.string().nullable(),
  observacao: z.string().nullish(),
  vigencia_desde: z.string(),
  vigencia_ate: z.string().nullable(),
  criada_por: z.string().nullable(),
  encerrada_por: z.string().nullable(),
});
export type RuleRow = z.infer<typeof ruleRow>;

const fundOption = z.object({
  id: z.string(),
  nome: z.string(),
  classes: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export type FundOption = z.infer<typeof fundOption>;

export const rulesResponseSchema = z.object({
  regras: z.array(ruleRow),
  fundos: z.array(fundOption),
});
export type RulesCatalog = z.infer<typeof rulesResponseSchema>;

const settingRow = z.object({
  fundo_id: z.string(),
  fundo: z.string().nullable(),
  classes: z.number(),
  tipo_anbima: z.string().nullable(),
  configurado: z.boolean(),
  base: z.string(),
  perfil: z.string(),
  perfil_sugerido: z.string().nullable(),
  nota: z.string().nullable(),
  vigencia_desde: z.string().nullable(),
  por: z.string().nullable(),
});
export type SettingRow = z.infer<typeof settingRow>;

export const settingsResponseSchema = z.object({ configuracoes: z.array(settingRow) });

export const createdResponseSchema = z.object({ id: z.string() });

/** Formulários (borda de entrada). */
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data.');

export const exceptionFormSchema = z.object({
  motivo: z.string().trim().min(10, 'O motivo precisa de pelo menos 10 caracteres.'),
  valida_ate: isoDay,
});

export const endRuleFormSchema = z.object({ ate: isoDay });

export const settingFormSchema = z.object({
  fundo_id: z.string().min(1, 'Escolha o fundo.'),
  base: z.string().min(1, 'Escolha a base da avaliação.'),
  perfil: z.string().min(1, 'Escolha o perfil.'),
  nota: z.string().trim().min(5, 'Diga de onde vem a decisão (pelo menos 5 caracteres).'),
  vigencia_desde: isoDay,
});

export const ruleBodySchema = z.object({
  fundo_id: z.string().min(1, 'Escolha o fundo.'),
  classe_id: z.string().nullable(),
  nome: z.string().trim().min(3, 'Dê um nome à regra (pelo menos 3 caracteres).'),
  tipo: z.string().min(1, 'Escolha o tipo da regra.'),
  alvo: z.string().nullable(),
  limite: z
    .number({ message: 'Informe o limite em % do PL.' })
    .min(0, 'O limite não pode ser negativo.')
    .max(100, 'O limite é um percentual do PL, até 100.'),
  severidade: z.enum(RULE_SEVERITIES, { message: 'Escolha a severidade.' }),
  fonte: z.string().min(1, 'Escolha a fonte.'),
  clausula: z.string().trim().min(3, 'Diga o artigo ou a cláusula de onde o limite vem.'),
  observacao: z.string().trim().nullable(),
  vigencia_desde: isoDay,
});
export type RuleBody = z.infer<typeof ruleBodySchema>;
