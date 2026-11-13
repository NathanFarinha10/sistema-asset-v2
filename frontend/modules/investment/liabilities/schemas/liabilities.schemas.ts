import { z } from 'zod';

/** Respostas e formulários de `/investment/liabilities` (pacote cotistas). */

const option = z.object({ id: z.string(), nome: z.string() });
export type Option = z.infer<typeof option>;

const portfolio = z.object({
  data: z.string(),
  fonte: z.string().nullish(),
  cotas: z.number().nullish(),
  cota: z.number().nullish(),
  pl: z.number().nullish(),
});

const classSummaryShape = {
  classe_id: z.string(),
  classe: z.string(),
  fundo_id: z.string(),
  fundo: z.string(),
  carteira: portfolio.nullish(),
  cotistas_com_papel: z.number().default(0),
  cotistas_com_posicao: z.number().default(0),
  cotas_lancadas: z.number().default(0),
  cobertura_pct: z.number().nullish(),
  cadastro_completo: z.boolean().default(false),
  maior_pct: z.number().nullish(),
  top5_pct: z.number().nullish(),
  hhi: z.number().nullish(),
  movimentacoes: z.number().default(0),
};

const classSummary = z.object(classSummaryShape);
export type ClassSummary = z.infer<typeof classSummary>;

const overview = z.object({
  versao: z.string().nullish(),
  data: z.string().nullish(),
  cobertura_completa_pct: z.number().nullish(),
  ve_nomes: z.boolean().default(false),
  tipos: z.array(option).default([]),
  classes: z.array(classSummary).default([]),
});
export type LiabilitiesOverview = z.infer<typeof overview>;

export const overviewResponseSchema = z.object({ passivo: overview });

const holderBase = {
  papel_id: z.string().nullish(),
  pessoa_id: z.string().nullish(),
  nome: z.string(),
  documento: z.string().nullish(),
  distribuidor: z.string().nullish(),
  conta: z.string().nullish(),
  perfil_investidor: z.string().nullish(),
  suitability: z.string().nullish(),
  papel_desde: z.string().nullish(),
  papel_ate: z.string().nullish(),
};

const holder = z.object({
  ...holderBase,
  cotas: z.number().default(0),
  valor: z.number().nullish(),
  pct: z.number().nullish(),
  aplicado: z.number().nullish(),
  resgatado: z.number().nullish(),
  come_cotas: z.number().nullish(),
  primeira: z.string().nullish(),
  ultima: z.string().nullish(),
});
export type Holder = z.infer<typeof holder>;

const roleWithoutPosition = z.object(holderBase);
export type RoleWithoutPosition = z.infer<typeof roleWithoutPosition>;

const movement = z.object({
  id: z.string(),
  papel_id: z.string().nullish(),
  cotista: z.string().nullish(),
  tipo: z.string(),
  tipo_nome: z.string().nullish(),
  data_de_cotizacao: z.string(),
  data_de_liquidacao: z.string().nullish(),
  cotas: z.number(),
  valor: z.number(),
  cota: z.number().nullish(),
  fonte: z.string().nullish(),
  observacao: z.string().nullish(),
  lancada_por: z.string().nullish(),
  lancada_em: z.string().nullish(),
  anulada: z.boolean().default(false),
  anulada_em: z.string().nullish(),
  anulada_por: z.string().nullish(),
  motivo_da_anulacao: z.string().nullish(),
});
export type Movement = z.infer<typeof movement>;

const classDetail = z.object({
  ...classSummaryShape,
  // No detalhe, `movimentacoes` é a lista; no resumo é a contagem.
  movimentacoes: z.array(movement).default([]),
  data: z.string().nullish(),
  ve_nomes: z.boolean().default(false),
  cotistas: z.array(holder).default([]),
  papeis_sem_posicao: z.array(roleWithoutPosition).default([]),
});
export type ClassDetailData = z.infer<typeof classDetail>;

export const classDetailResponseSchema = z.object({ classe: classDetail });

export const createdResponseSchema = z.object({ id: z.string() });

/** Formulários: a pessoa digita, o Zod valida antes de a chamada sair. */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.');

export const movementBodySchema = z.object({
  papel_id: z.string().min(1, 'Escolha o cotista.'),
  tipo: z.string().min(1, 'Escolha o tipo.'),
  data_de_cotizacao: isoDate,
  data_de_liquidacao: isoDate.optional(),
  cotas: z
    .number({ error: 'Informe as cotas.' })
    .positive({ error: 'As cotas precisam ser maiores que zero.' }),
  valor: z
    .number({ error: 'Informe o valor.' })
    .positive({ error: 'O valor precisa ser maior que zero.' }),
  cota: z
    .number({ error: 'A cota precisa ser um número.' })
    .positive({ error: 'A cota precisa ser maior que zero.' })
    .optional(),
  observacao: z.string().trim().min(1).optional(),
});
export type MovementBody = z.infer<typeof movementBodySchema>;

export const annulFormSchema = z.object({
  motivo: z.string().trim().min(5, 'Explique o motivo, com ao menos 5 caracteres.'),
});
