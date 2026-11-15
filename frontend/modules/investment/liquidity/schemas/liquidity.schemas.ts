import { z } from 'zod';

/** Respostas e formulários de `/investment/liquidity` (pacote controle). */

const option = z.object({ id: z.string(), nome: z.string() });
export type Option = z.infer<typeof option>;

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string().nullish(),
  selo: z.string(),
});
export type LiquidityMetric = z.infer<typeof metric>;

const portfolioRead = z.object({
  classe_id: z.string(),
  classe: z.string().nullish(),
  carteira_id: z.string(),
  data: z.string(),
  fonte: z.string(),
  pl: z.number().nullish(),
  cota: z.number().nullish(),
  linhas: z.number().nullish(),
});
export type PortfolioRead = z.infer<typeof portfolioRead>;

const curvePoint = z.object({
  dia: z.number(),
  caixa: z.number(),
  pct_ativos: z.number(),
});
export type CurvePoint = z.infer<typeof curvePoint>;

const curveStep = z.object({
  dias: z.number(),
  valor: z.number(),
  pct_pl: z.number().nullish(),
  pct_ativos: z.number().nullish(),
});
export type CurveStep = z.infer<typeof curveStep>;

const illiquid = z.object({
  valor: z.number(),
  pct_ativos: z.number().nullish(),
  pct_pl: z.number().nullish(),
});

const assetByTerm = z.object({
  chave: z.string(),
  nome: z.string(),
  natureza: z.string().nullish(),
  natureza_nome: z.string().nullish(),
  valor: z.number(),
  regra: z.string().nullish(),
  regra_nome: z.string().nullish(),
  dia: z.number().nullish(),
  iliquido: z.number().nullish(),
});
export type AssetByTerm = z.infer<typeof assetByTerm>;

const curve = z.object({
  ativos: z.number().nullish(),
  pl: z.number().nullish(),
  caixa_de_hoje: z.number().nullish(),
  origem_do_caixa: z.string().nullish(),
  pontos: z.array(curvePoint).default([]),
  degraus: z.array(curveStep).default([]),
  iliquido: illiquid.nullish(),
  liquidez_total_em: z.number().nullish(),
  cotas_no_prazo_padrao: z.number().nullish(),
  ativos_por_prazo: z.array(assetByTerm).default([]),
});
export type LiquidityCurve = z.infer<typeof curve>;

const coverage = z.object({
  situacao: z.string(),
  nota: z.string().nullish(),
  prazo_dias: z.number().nullish(),
  stress_pct: z.number().nullish(),
  stress_valor: z.number().nullish(),
  fila_no_prazo: z.number().nullish(),
  /** O maior cotista lançado no Passivo; ausente em execuções antigas. */
  maior_cotista: z
    .object({ valor: z.number(), cadastro_completo: z.boolean().default(false) })
    .nullish(),
  /** Qual dos três define o exigido; ausente em execuções antigas. */
  definido_por: z.string().nullish(),
  exigido: z.number().nullish(),
  liquidavel: z.number().nullish(),
  razao: z.number().nullish(),
  cobre: z.boolean().nullish(),
});
export type Coverage = z.infer<typeof coverage>;

const ladderEntry = z.object({
  id: z.string(),
  data: z.string(),
  rotulo: z.string().nullish(),
  movimento: z.number().nullish(),
  saldo: z.number().nullish(),
  tipo: z.string(),
  vencido: z.boolean().default(false),
});
export type LadderEntry = z.infer<typeof ladderEntry>;

const monthEntry = z.object({
  mes: z.string(),
  rotulo: z.string().nullish(),
  resgates: z.number().nullish(),
  entradas: z.number().nullish(),
  saldo: z.number().nullish(),
});
export type MonthEntry = z.infer<typeof monthEntry>;

const cash = z.object({
  abertura: z.number().nullish(),
  escada: z.array(ladderEntry).default([]),
  meses: z.array(monthEntry).default([]),
  total_resgates: z.number().nullish(),
  total_entradas: z.number().nullish(),
  saldo_final: z.number().nullish(),
  minimo: z.number().nullish(),
  minimo_em: z.string().nullish(),
  minimo_pct_pl: z.number().nullish(),
  politica_pct: z.number().nullish(),
  politica_valor: z.number().nullish(),
  limite_de_caixa: z.number().nullish(),
  ruptura_em: z.string().nullish(),
  resgates_previstos: z.number().nullish(),
  entradas_previstas: z.number().nullish(),
  vencidos: z.number().nullish(),
});
export type CashProjection = z.infer<typeof cash>;

const pressure = z.object({
  sob_pressao: z.boolean(),
  motivos: z.array(z.object({ id: z.string(), texto: z.string() })).default([]),
  criterio: z.string().nullish(),
});
export type Pressure = z.infer<typeof pressure>;

const warning = z.object({ tipo: z.string(), texto: z.string() });
export type LiquidityWarning = z.infer<typeof warning>;

const result = z.object({
  carteiras: z.array(portfolioRead).default([]),
  curva: curve,
  cobertura: coverage,
  caixa: cash,
  pressao: pressure,
  avisos: z.array(warning).default([]),
});
export type LiquidityResult = z.infer<typeof result>;

const lastRun = z.object({
  id: z.string(),
  data: z.string().nullish(),
  data_da_carteira: z.string().nullish(),
  em: z.string().nullish(),
  pl: z.number().nullish(),
  sob_pressao: z.boolean().default(false),
  resultado: result,
});
export type LastRun = z.infer<typeof lastRun>;

const fundClass = option;

const fundBase = {
  fundo_id: z.string(),
  fundo: z.string(),
  classes: z.array(fundClass).default([]),
  condominio: z.string().nullish(),
  prazo_cotizacao: z.number().nullish(),
  prazo_liquidacao: z.number().nullish(),
  contagem_de_dias: z.string().nullish(),
  falta_no_cadastro: z.array(z.string()).default([]),
};

const fundRow = z.object({
  ...fundBase,
  resgates_previstos: z.number().default(0),
  ultima_execucao: lastRun.nullish(),
});
export type FundRow = z.infer<typeof fundRow>;

const overview = z.object({
  versao: z.string().nullish(),
  horizonte_dias: z.number().default(360),
  degraus: z.array(z.number()).default([]),
  stress_pct: z.number().nullish(),
  regras: z.array(option).default([]),
  tipos_de_resgate: z.array(option).default([]),
  situacoes_de_resgate: z.array(option).default([]),
  metricas: z.array(metric).default([]),
  fundos: z.array(fundRow).default([]),
});
export type LiquidityOverview = z.infer<typeof overview>;

export const overviewResponseSchema = z.object({ liquidez: overview });

const redemption = z.object({
  id: z.string(),
  fundo_id: z.string(),
  classe_id: z.string().nullish(),
  /** O cotista do cadastro a quem o resgate se refere, quando foi apontado. */
  papel_id: z.string().nullish(),
  tipo: z.string(),
  cliente: z.string(),
  codigo_pco: z.string().nullish(),
  data_do_pedido: z.string().nullish(),
  data_de_cotizacao: z.string().nullish(),
  data_de_liquidacao: z.string(),
  cotas: z.number().nullish(),
  resgate_total: z.boolean().default(false),
  valor: z.number(),
  situacao: z.string(),
  observacao: z.string().nullish(),
  criado_em: z.string().nullish(),
  fechado_em: z.string().nullish(),
  nota_do_fechamento: z.string().nullish(),
  criado_por: z.string().nullish(),
  fechado_por: z.string().nullish(),
});
export type Redemption = z.infer<typeof redemption>;

const policy = z.object({
  id: z.string(),
  caixa_minimo_pct: z.number(),
  caixa_manual: z.number().nullish(),
  considerar_plano: z.boolean().default(false),
  nota: z.string().nullish(),
  origem: z.string().nullish(),
  vigencia_desde: z.string(),
  vigencia_ate: z.string().nullish(),
  por: z.string().nullish(),
});
export type Policy = z.infer<typeof policy>;

const fundDetail = z.object({
  ...fundBase,
  ultima_execucao: lastRun.nullish(),
  resgates: z.array(redemption).default([]),
  proximos_30_dias: z.array(z.string()).default([]),
  politicas: z.array(policy).default([]),
});
export type FundDetailData = z.infer<typeof fundDetail>;

export const fundDetailResponseSchema = z.object({ fundo: fundDetail });

export const suggestedDatesSchema = z.object({
  datas: z
    .object({
      data_de_cotizacao: z.string(),
      data_de_liquidacao: z.string(),
    })
    .nullish(),
  contagem_de_dias: z.string().nullish(),
  falta_no_cadastro: z.array(z.string()).default([]),
  valor_estimado: z.number().nullish(),
});
export type SuggestedDates = z.infer<typeof suggestedDatesSchema>;

const profile = z.object({
  id: z.string(),
  instrumento_id: z.string(),
  instrumento: z.string(),
  giro_diario: z.number().nullish(),
  prazo_de_resgate: z.number().nullish(),
  nota: z.string().nullish(),
  origem: z.string().nullish(),
  vigencia_desde: z.string(),
  vigencia_ate: z.string().nullish(),
  criado_por: z.string().nullish(),
  encerrado_por: z.string().nullish(),
});
export type Profile = z.infer<typeof profile>;

const shareHolding = z.object({
  instrumento_id: z.string(),
  instrumento: z.string(),
  valor_nas_carteiras: z.number().nullish(),
  fundos: z.array(z.string()).default([]),
  tem_perfil: z.boolean().default(false),
});
export type ShareHolding = z.infer<typeof shareHolding>;

export const profilesResponseSchema = z.object({
  perfis: z.array(profile).default([]),
  cotas_nas_carteiras: z.array(shareHolding).default([]),
});
export type ProfilesCatalog = z.infer<typeof profilesResponseSchema>;

export const createdResponseSchema = z.object({ id: z.string() });

/** Só o que o modal de resgate precisa dos cotistas de uma classe: o papel e o nome. */
const classHolder = z.object({ papel_id: z.string().nullish(), nome: z.string() });

export const classHoldersResponseSchema = z.object({
  classe: z.object({
    ve_nomes: z.boolean().default(false),
    cotistas: z.array(classHolder).default([]),
    papeis_sem_posicao: z.array(classHolder).default([]),
  }),
});

export interface ClassHolders {
  /** Sem permissão de ver nomes, não há cotista a apontar. */
  seesNames: boolean;
  holders: { id: string; name: string }[];
}

export const runResultSchema = z.object({
  data: z.string().nullish(),
  avaliados: z.number().default(0),
  sem_carteira: z.number().default(0),
  sob_pressao: z.number().default(0),
  pendencias_de_cadastro: z.number().default(0),
});
export type RunResult = z.infer<typeof runResultSchema>;

/** Formulários: a pessoa digita, o Zod valida antes de a chamada sair. */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.');

export const REDEMPTION_KINDS = ['resgate', 'entrada'] as const;

export const redemptionBodySchema = z.object({
  fundo_id: z.string().min(1, 'Escolha o fundo.'),
  classe_id: z.string().nullable(),
  papel_id: z.string().min(1).optional(),
  tipo: z.enum(REDEMPTION_KINDS, { error: 'Escolha o tipo.' }),
  cliente: z.string().trim().min(1, 'Informe o cliente.'),
  codigo_pco: z.string().trim().nullable(),
  data_do_pedido: isoDate.nullable(),
  data_de_cotizacao: isoDate.nullable(),
  data_de_liquidacao: isoDate,
  cotas: z.number({ error: 'As cotas precisam ser um número.' }).positive().nullable(),
  resgate_total: z.boolean(),
  valor: z
    .number({ error: 'Informe o valor.' })
    .positive({ error: 'O valor precisa ser maior que zero.' }),
  observacao: z.string().trim().nullable(),
});
export type RedemptionBody = z.infer<typeof redemptionBodySchema>;

export const policyBodySchema = z.object({
  fundo_id: z.string().min(1, 'Escolha o fundo.'),
  caixa_minimo_pct: z
    .number({ error: 'Informe o caixa mínimo.' })
    .min(0, { error: 'O caixa mínimo vai de 0 a 100%.' })
    .max(100, { error: 'O caixa mínimo vai de 0 a 100%.' }),
  caixa_manual: z.number({ error: 'O caixa de hoje precisa ser um número.' }).min(0).nullable(),
  considerar_plano: z.boolean(),
  nota: z.string().trim().min(1, 'Explique a política na nota.'),
  vigencia_desde: isoDate,
});
export type PolicyBody = z.infer<typeof policyBodySchema>;

export const profileBodySchema = z
  .object({
    instrumento_id: z.string().min(1, 'Escolha o instrumento.'),
    giro_diario: z
      .number({ error: 'O giro diário precisa ser um número.' })
      .min(0, { error: 'O giro diário não pode ser negativo.' })
      .nullable(),
    prazo_de_resgate: z
      .number({ error: 'O prazo precisa ser um número de dias.' })
      .int({ error: 'O prazo é em dias inteiros.' })
      .min(0, { error: 'O prazo não pode ser negativo.' })
      .nullable(),
    nota: z.string().trim().min(1, 'Explique a origem do perfil na nota.'),
    vigencia_desde: isoDate,
  })
  .refine((body) => body.giro_diario !== null || body.prazo_de_resgate !== null, {
    error: 'Informe o giro diário, o prazo de resgate ou os dois.',
    path: ['giro_diario'],
  });
export type ProfileBody = z.infer<typeof profileBodySchema>;

export const endProfileFormSchema = z.object({ ate: isoDate });

export const cancelFormSchema = z.object({
  motivo: z.string().trim().min(1, 'Informe o motivo do cancelamento.'),
});
