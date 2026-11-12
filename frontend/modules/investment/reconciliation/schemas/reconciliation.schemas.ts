import { z } from 'zod';

/** Respostas de `/investment/reconciliation` (pacote reconciliacao). */

export const BREAK_UNITS = ['quantidade', 'preco', 'valor', 'cota'] as const;
export const BREAK_STATUSES = ['aberta', 'resolvida', 'justificada'] as const;
export const EVENT_TYPES = [
  'aberta',
  'atualizada',
  'causa',
  'chamado',
  'pedido_de_justificativa',
  'justificada',
  'resolvida',
] as const;
export const CHANGE_KINDS = ['entrou', 'saiu', 'alterado', 'igual'] as const;

export type BreakUnit = (typeof BREAK_UNITS)[number];
export type BreakStatus = (typeof BREAK_STATUSES)[number];
export type EventType = (typeof EVENT_TYPES)[number];
export type ChangeKind = (typeof CHANGE_KINDS)[number];

const classRow = z.object({
  classe_id: z.string(),
  classe: z.string(),
  fundo_id: z.string(),
  fundo: z.string(),
  livro_desde: z.string().nullable(),
  ultima_carteira: z.string().nullable(),
  carteiras: z.number(),
  ultima_execucao: z.object({ data: z.string(), em: z.string(), quebras: z.number() }).nullable(),
  abertas: z.number(),
  justificadas: z.number(),
  resolvidas: z.number(),
});
export type ReconciliationClass = z.infer<typeof classRow>;

const metric = z.object({
  id: z.string(),
  nome: z.string(),
  definicao: z.string(),
  selo: z.string(),
});
export type ReconciliationMetric = z.infer<typeof metric>;

export const overviewResponseSchema = z.object({
  reconciliacao: z.object({
    versao: z.string(),
    politica: z.object({
      quantidade_relativa: z.number(),
      preco_relativo: z.number(),
      valor_piso: z.number(),
      valor_relativo: z.number(),
      cota_pb: z.number(),
    }),
    causas: z.array(z.object({ id: z.string(), nome: z.string() })),
    metricas: z.array(metric),
    classes: z.array(classRow),
  }),
});
export type ReconciliationOverview = z.infer<typeof overviewResponseSchema>['reconciliacao'];

const breakRow = z.object({
  id: z.string(),
  fundo_id: z.string(),
  fundo: z.string().nullable(),
  classe_id: z.string(),
  classe: z.string().nullable(),
  tipo: z.string(),
  tipo_nome: z.string(),
  rotulo: z.string(),
  instrumento_id: z.string().nullable(),
  unidade: z.enum(BREAK_UNITS),
  livro: z.number().nullable(),
  administrador: z.number().nullable(),
  diferenca: z.number().nullable(),
  em_reais: z.number().nullable(),
  desde: z.string(),
  ate: z.string(),
  ocorrencias: z.number(),
  situacao: z.enum(BREAK_STATUSES),
  causa: z.string().nullable(),
  causa_nome: z.string().nullable(),
  observacao_da_causa: z.string().nullable(),
  pedido_de_justificativa_id: z.string().nullable(),
  aberta_em: z.string(),
  fechada_em: z.string().nullable(),
});
export type ReconciliationBreak = z.infer<typeof breakRow>;

export const breaksResponseSchema = z.object({ quebras: z.array(breakRow) });

const historyEvent = z.object({
  tipo: z.enum(EVENT_TYPES),
  nota: z.string().nullable(),
  dados: z.unknown(),
  por: z.string().nullable(),
  em: z.string(),
});
export type BreakEvent = z.infer<typeof historyEvent>;

const breakDetail = breakRow.extend({
  instrumento: z.string().nullable(),
  detalhes: z.unknown(),
  apontada_por: z.string().nullable(),
  fechada_por: z.string().nullable(),
  nota_do_fechamento: z.string().nullable(),
  historico: z.array(historyEvent),
});
export type BreakDetail = z.infer<typeof breakDetail>;

export const breakDetailResponseSchema = z.object({ quebra: breakDetail });

export const runResultSchema = z.object({
  execucao_id: z.string(),
  quebras: z.number(),
  novas: z.number(),
  mantidas: z.number(),
  resolvidas: z.number(),
  ja_justificadas: z.number(),
});
export type RunResult = z.infer<typeof runResultSchema>;

export const fileCheckResultSchema = z.object({
  classes: z.number(),
  carteiras: z.number(),
  novas: z.number(),
  mantidas: z.number(),
});
export type FileCheckResult = z.infer<typeof fileCheckResultSchema>;

export const justifyResponseSchema = z.object({ pedido_id: z.string() });

/** `detalhes` de uma quebra `arquivo_inconsistente`. */
export const fileInconsistencySchema = z.object({
  conta: z.string(),
  carteiras: z.array(z.object({ data: z.string(), fonte: z.string(), diferenca: z.number() })),
});
export type FileInconsistency = z.infer<typeof fileInconsistencySchema>;

/** `detalhes` dos demais tipos. */
export const singleDetailSchema = z.object({ data: z.string(), fonte: z.string() });

const side = z.object({
  data: z.string(),
  fonte: z.string(),
  fecha_consigo: z.boolean(),
  pl: z.number(),
  cota: z.number(),
  cotas: z.number(),
  a_receber: z.number().nullable(),
  a_pagar: z.number().nullable(),
});
export type InvestigationSide = z.infer<typeof side>;

const bridge = z.object({
  variacao_do_pl: z.number(),
  variacao_das_linhas: z.number(),
  efeito_quantidade: z.number(),
  efeito_preco: z.number(),
  variacao_a_receber: z.number().nullable(),
  variacao_a_pagar: z.number().nullable(),
  residuo: z.number().nullable(),
  fluxo_de_cotistas: z.number(),
  nao_explicado_por_preco: z.number(),
  nao_explicado_pct: z.number(),
});
export type InvestigationBridge = z.infer<typeof bridge>;

const investigationLine = z.object({
  chave: z.string(),
  instrumento_id: z.string().nullable(),
  nome: z.string(),
  no_arquivo: z.string(),
  emissor_cnpj: z.string().nullable(),
  bloco: z.string(),
  mudanca: z.enum(CHANGE_KINDS),
  lotes: z.number(),
  quantidade_anterior: z.number().nullable(),
  quantidade: z.number().nullable(),
  preco_anterior: z.number().nullable(),
  preco: z.number().nullable(),
  valor_anterior: z.number(),
  valor: z.number(),
  variacao: z.number(),
  efeito_quantidade: z.number(),
  efeito_preco: z.number(),
});
export type InvestigationLine = z.infer<typeof investigationLine>;

const provision = z.object({
  codigo: z.string(),
  sentido: z.string(),
  anterior: z.number(),
  atual: z.number(),
  variacao: z.number(),
});
export type InvestigationProvision = z.infer<typeof provision>;

export const investigationResponseSchema = z.object({
  investigacao: z.object({
    classe_id: z.string(),
    classe: z.string(),
    fundo: z.string(),
    datas: z.array(z.string()),
    atual: side,
    anterior: side.nullable(),
    dias_uteis_entre: z.number().nullable(),
    ponte: bridge.nullable(),
    linhas: z.array(investigationLine),
    provisoes: z.array(provision),
    sugestoes: z.array(
      z.object({ tipo: z.string(), chave: z.string().nullable(), texto: z.string() })
    ),
  }),
});
export type Investigation = z.infer<typeof investigationResponseSchema>['investigacao'];

/** Formulários (borda de entrada). */
export const causeFormSchema = z.object({
  causa: z.string().min(1, 'Escolha a causa.'),
  observacao: z.string().trim().max(500, 'A observação passa de 500 caracteres.').optional(),
});

export const ticketFormSchema = z.object({
  referencia: z.string().trim().max(120, 'A referência passa de 120 caracteres.').optional(),
  texto: z.string().trim().min(5, 'Descreva o que foi perguntado (pelo menos 5 caracteres).'),
});

export const justifyFormSchema = z.object({
  causa: z.string().min(1, 'Escolha a causa.'),
  motivo: z.string().trim().min(10, 'O motivo precisa de pelo menos 10 caracteres.'),
});

export const runFormSchema = z.object({
  classe_id: z.string().min(1, 'Escolha a classe.'),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data da carteira.'),
});
