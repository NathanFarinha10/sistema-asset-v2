import { z } from 'zod';

/** Respostas e formulários de `/investment/statements` (pacote pagina-fundo). */

export const STATEMENT_KINDS = ['dre', 'dfc', 'bp'] as const;
export const LINE_KINDS = ['line', 'subtotal', 'total', 'header'] as const;
export const ENTRY_STATUSES = ['rascunho', 'fechado'] as const;
export const GRANULARITIES = ['mensal', 'trimestral', 'semestral', 'anual'] as const;

export type StatementKind = (typeof STATEMENT_KINDS)[number];
export type LineKind = (typeof LINE_KINDS)[number];
export type EntryStatus = (typeof ENTRY_STATUSES)[number];
export type Granularity = (typeof GRANULARITIES)[number];

const statementKind = z.enum(STATEMENT_KINDS);
const lineKind = z.enum(LINE_KINDS);

const line = z.object({
  id: z.string().nullable(),
  secao: z.string(),
  codigo: z.string().nullable(),
  rotulo: z.string(),
  tipo: lineKind,
  sinal: z.number(),
  /** Com o sinal aplicado (e os totais já resolvidos pelo motor). */
  valor: z.number(),
  valor_digitado: z.number(),
  valor_sugerido: z.number().nullable(),
  fonte_automatica: z.string().nullable(),
  editado: z.boolean(),
  nota: z.string().nullable(),
  selo: z.enum(['manual', 'estimado']).nullable(),
});
export type StatementLine = z.infer<typeof line>;

const statement = z.object({
  demonstracao: statementKind,
  rotulo: z.string(),
  total: z.number(),
  linhas: z.array(line),
});
export type Statement = z.infer<typeof statement>;

const balance = z
  .object({
    ativo: z.number(),
    passivo: z.number(),
    patrimonio_liquido: z.number(),
    diferenca: z.number(),
    fecha: z.boolean(),
  })
  .nullable();
export type Balance = z.infer<typeof balance>;

const entry = z.object({
  id: z.string(),
  competencia: z.string(),
  status: z.enum(ENTRY_STATUSES),
  /** `plataforma` ou `sistema_anterior` (dado manual migrado). */
  origem: z.string(),
  modelo_id: z.string().nullable(),
  modelo: z.string(),
  atualizado_em: z.string().nullable(),
  atualizado_por: z.string().nullable(),
  fechado_em: z.string().nullable(),
  fechado_por: z.string().nullable(),
  demonstracoes: z.array(statement),
  balanco: balance,
  historico: z.array(
    z.object({
      acao: z.string(),
      nota: z.string().nullable(),
      por: z.string().nullable(),
      em: z.string(),
    })
  ),
});
export type Entry = z.infer<typeof entry>;

export const entryResponseSchema = z.object({ apuracao: entry.nullable() });

export const periodsResponseSchema = z.object({
  competencias: z.array(
    z.object({
      competencia: z.string(),
      status: z.enum(['sem_apuracao', 'rascunho', 'fechado']),
      origem: z.string().nullable(),
      tem_carteira: z.boolean(),
      atualizado_em: z.string().nullable(),
      atualizado_por: z.string().nullable(),
    })
  ),
});
export type PeriodRow = z.infer<typeof periodsResponseSchema>['competencias'][number];

const templateHead = z.object({
  id: z.string(),
  chave: z.string(),
  versao: z.number(),
  nome: z.string(),
  descricao: z.string().nullable(),
  do_sistema: z.boolean(),
  criado_por: z.string().nullable(),
  criado_em: z.string(),
});

export const templatesResponseSchema = z.object({
  versao: z.string(),
  fontes_automaticas: z.array(z.object({ id: z.string(), nome: z.string() })),
  modelos: z.array(templateHead.extend({ linhas: z.number(), classes: z.number() })),
});
export type TemplatesCatalog = z.infer<typeof templatesResponseSchema>;
export type TemplateSummary = TemplatesCatalog['modelos'][number];

const templateLine = z.object({
  demonstracao: statementKind,
  secao: z.string(),
  codigo: z.string().nullable(),
  rotulo: z.string(),
  tipo: lineKind,
  sinal: z.number(),
  fonte_automatica: z.string().nullable(),
});
export type TemplateLine = z.infer<typeof templateLine>;

export const templateResponseSchema = z.object({
  modelo: templateHead.extend({
    encerrado_em: z.string().nullable(),
    linhas: z.array(templateLine),
  }),
});
export type TemplateDetail = z.infer<typeof templateResponseSchema>['modelo'];

export const assignmentResponseSchema = z.object({
  atribuicao: z.object({ modelo_id: z.string(), modelo: z.string(), desde: z.string() }).nullable(),
});
export type Assignment = z.infer<typeof assignmentResponseSchema>['atribuicao'];

export const consolidationResponseSchema = z.object({
  granularidade: z.enum(GRANULARITIES),
  rotulo: z.string(),
  ano: z.number(),
  periodos: z.array(
    z.object({
      periodo: z.string(),
      rotulo: z.string(),
      meses_fechados: z.array(z.string()),
      meses_esperados: z.number(),
      completo: z.boolean(),
      demonstracoes: z.array(statement),
      balanco: balance,
    })
  ),
});
export type Consolidation = z.infer<typeof consolidationResponseSchema>;
export type ConsolidatedPeriod = Consolidation['periodos'][number];

/** O corpo de criar e editar modelo. */
export interface TemplateBody {
  nome: string;
  descricao: string | null;
  linhas: TemplateLine[];
}

export interface LineValue {
  id: string;
  valor: number;
  nota: string | null;
}
