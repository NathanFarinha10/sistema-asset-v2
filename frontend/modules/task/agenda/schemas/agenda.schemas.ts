import { z } from 'zod';

/** Respostas de `/task/agenda`, validadas na borda. */

const ruleSchema = z.object({
  unidade: z.enum(['dia', 'semana', 'mes', 'ano']).nullable(),
  intervalo: z.number(),
  ancora: z.enum(['mesmo_dia', 'ultimo_dia_util', 'dias_uteis_apos_periodo']),
  deslocamento: z.number(),
  ajuste: z.enum(['anterior', 'seguinte', 'manter']),
  descricao: z.string(),
});

export const agendaOptionsSchema = z.object({
  fundos: z.array(z.object({ id: z.string(), nome: z.string() })),
  areas: z.array(z.object({ area: z.string(), nome: z.string() })),
  antecedencia_padrao: z.number(),
  categorias: z.array(
    z.object({
      codigo: z.string(),
      nome: z.string(),
      area_padrao: z.string(),
      evidencia: z.string(),
    })
  ),
  tipos_documento: z.array(
    z.object({ codigo: z.string(), nome: z.string(), contrato: z.boolean() })
  ),
});
export type AgendaOptions = z.infer<typeof agendaOptionsSchema>;

export const seriesSchema = z.object({
  id: z.string(),
  fundo_id: z.string(),
  fundo_nome: z.string().nullable(),
  titulo: z.string(),
  categoria: z.string(),
  categoria_nome: z.string(),
  area: z.string(),
  area_nome: z.string(),
  regra: ruleSchema,
  inicio: z.string().nullable(),
  fim: z.string().nullable(),
  antecedencia_dias_uteis: z.number(),
  observacoes: z.string().nullable(),
  origem: z.string(),
  encerrada_em: z.string().nullable(),
});
export type ObligationSeries = z.infer<typeof seriesSchema>;

export const seriesListSchema = z.object({
  obrigacoes: z.array(seriesSchema.extend({ pendentes: z.number() })),
});
export type SeriesRow = z.infer<typeof seriesListSchema>['obrigacoes'][number];

export const occurrenceSchema = z.object({
  id: z.string(),
  vencimento: z.string(),
  abre_na_fila_em: z.string(),
  situacao: z.enum(['pendente', 'cumprida', 'cancelada']),
  atrasada: z.boolean(),
  item_fila_id: z.string().nullable(),
  fechada_em: z.string().nullable(),
  fechada_por: z.string().nullable(),
  observacao: z.string().nullable(),
  evidencias: z.array(
    z.object({
      id: z.string(),
      titulo: z.string(),
      tipo: z.string(),
      arquivo: z.string().nullable(),
    })
  ),
  obrigacao: seriesSchema,
});
export type Occurrence = z.infer<typeof occurrenceSchema>;

export const overviewSchema = z.object({
  agenda: z.object({
    hoje: z.string(),
    ocorrencias: z.array(occurrenceSchema),
    contratos: z.array(
      z.object({
        id: z.string(),
        fundo_nome: z.string().nullable(),
        titulo: z.string(),
        tipo_nome: z.string(),
        contraparte: z.string().nullable(),
        vigencia_fim: z.string().nullable(),
        situacao: z.string(),
        dias: z.number().nullable(),
      })
    ),
    liquidacoes: z.array(
      z.object({
        id: z.string(),
        fundo_nome: z.string().nullable(),
        tipo: z.string(),
        data: z.string().nullable(),
        descricao: z.string(),
      })
    ),
  }),
});
export type AgendaOverview = z.infer<typeof overviewSchema>['agenda'];

export const templatesSchema = z.object({
  perfil: z.string(),
  aviso: z.string(),
  modelos: z.array(
    z.object({
      codigo: z.string(),
      titulo: z.string(),
      categoria: z.string(),
      categoria_nome: z.string(),
      area_padrao: z.string(),
      regra: ruleSchema,
      dica: z.string(),
    })
  ),
});
export type ObligationTemplates = z.infer<typeof templatesSchema>;

export const documentSchema = z.object({
  id: z.string(),
  fundo_nome: z.string().nullable(),
  grupo: z.string(),
  tipo_nome: z.string(),
  titulo: z.string(),
  data_ref: z.string().nullable(),
  resumo: z.string().nullable(),
  contraparte: z.string().nullable(),
  vigencia_inicio: z.string().nullable(),
  vigencia_fim: z.string().nullable(),
  protocolo: z.string().nullable(),
  ocorrencia_id: z.string().nullable(),
  arquivo: z.object({ nome: z.string().nullable(), tamanho: z.number().nullable() }).nullable(),
  guardado_por: z.string().nullable(),
  guardado_em: z.string(),
});
export type FundDocument = z.infer<typeof documentSchema>;

export const documentListSchema = z.object({ documentos: z.array(documentSchema) });

export const syncResultSchema = z.object({
  ocorrencias_criadas: z.number(),
  itens_abertos: z.number(),
});

/** O formulário da nova obrigação (a regra vai à parte, do componente de recorrência). */
export const newObligationSchema = z
  .object({
    fundo_id: z.string().min(1, 'Escolha o fundo'),
    titulo: z.string().trim().min(3, 'Dê um título'),
    categoria: z.string().min(1, 'Escolha a categoria'),
    area: z.string().min(1, 'Escolha a área'),
    inicio: z.string().min(1, 'Informe a primeira data'),
    fim: z.string(),
    antecedencia: z.number().int().min(0).max(60),
    observacoes: z.string().trim(),
    modelo: z.string(),
  })
  .refine((o) => !o.fim || o.fim >= o.inicio, {
    message: 'O fim é anterior à primeira data',
    path: ['fim'],
  });
export type NewObligationForm = z.infer<typeof newObligationSchema>;

/** O formulário do documento (a evidência é um documento ligado à ocorrência). */
export const newDocumentSchema = z
  .object({
    fundo_id: z.string().min(1, 'Escolha o fundo'),
    tipo: z.string().min(1, 'Escolha o tipo'),
    titulo: z.string().trim().min(1, 'Dê um título'),
    data_ref: z.string().min(1, 'Informe a data do documento'),
    resumo: z.string().trim(),
    contraparte: z.string().trim(),
    vigencia_inicio: z.string(),
    vigencia_fim: z.string(),
    protocolo: z.string().trim(),
  })
  .refine((d) => !d.vigencia_inicio || !d.vigencia_fim || d.vigencia_fim >= d.vigencia_inicio, {
    message: 'O fim da vigência é anterior ao início',
    path: ['vigencia_fim'],
  });
export type NewDocumentForm = z.infer<typeof newDocumentSchema>;
