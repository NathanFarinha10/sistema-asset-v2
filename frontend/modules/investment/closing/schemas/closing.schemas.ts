import { z } from 'zod';

/** Resposta de `/investment/closing/day`, validada na borda. */
export const dayResponseSchema = z.object({
  dia: z.object({
    data: z.string(),
    ultima_data_sistema: z.string().nullable(),
    versao: z.string(),
    total: z.number(),
    pendentes: z.number(),
    por_situacao: z.object({
      ausente: z.number(),
      divergente: z.number(),
      a_validar: z.number(),
      validada: z.number(),
    }),
    pl_recebido: z.number(),
    classes: z.array(
      z.object({
        fundo_id: z.string(),
        fundo_nome: z.string(),
        classe_id: z.string(),
        classe_nome: z.string().nullable(),
        situacao: z.enum(['ausente', 'divergente', 'a_validar', 'validada']),
        situacao_nome: z.string(),
        carteira_id: z.string().nullable(),
        pl: z.number().nullable(),
        ultima_data: z.string().nullable(),
        dias_sem_carteira: z.number().nullable(),
        fonte: z.string().nullable(),
        reconstrucao: z.boolean().nullable(),
        arquivo: z.string().nullable(),
        recebido_em: z.string().nullable(),
      })
    ),
    livros: z.array(
      z.object({
        classe_id: z.string(),
        fundo_nome: z.string(),
        classe_nome: z.string().nullable(),
        corte: z.string(),
        cota_oficial: z.number().nullable(),
        cota_gerencial: z.number().nullable(),
        diferenca_pb: z.number().nullable(),
        selo: z.string().nullable(),
        calculada_em: z.string().nullable(),
      })
    ),
    controles: z
      .object({
        resumo: z.object({
          fundos: z.number(),
          em_dia: z.number(),
          defasados: z.number(),
          nunca_avaliados: z.number(),
          rompimentos_abertos: z.number(),
          sob_pressao: z.number(),
        }),
        fundos: z.array(
          z.object({
            fundo_id: z.string(),
            fundo_nome: z.string(),
            ultima_carteira: z.string().nullable(),
            controles: z.array(
              z.object({
                controle: z.string(),
                controle_nome: z.string(),
                situacao: z.enum(['em_dia', 'defasado', 'nunca']),
                situacao_nome: z.string(),
                carteira_lida: z.string().nullable(),
                avaliado_em: z.string().nullable(),
                disparo: z.string().nullable(),
              })
            ),
            rompimentos_abertos: z.number(),
            rompimentos_bloqueantes: z.number(),
            sob_pressao: z.boolean().nullable(),
          })
        ),
      })
      .nullable()
      .default(null),
    liquidacoes: z.array(
      z.object({
        lancamento_id: z.string(),
        fundo_nome: z.string(),
        classe_nome: z.string().nullable(),
        tipo: z.string(),
        data_operacao: z.string(),
        descricao: z.string(),
        caixa: z.number(),
      })
    ),
    metricas: z.array(
      z.object({ id: z.string(), nome: z.string(), definicao: z.string(), selo: z.string() })
    ),
  }),
});
export type DayView = z.infer<typeof dayResponseSchema>['dia'];
