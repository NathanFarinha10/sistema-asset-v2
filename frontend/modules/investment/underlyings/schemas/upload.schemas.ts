import { z } from 'zod';

/**
 * As respostas dos arquivos que alimentam o painel de CCIs (arquivo mensal da servicer e arquivo de
 * pagamentos), validadas na borda. Os dois contratos têm o mesmo desenho (prévia → confirmar o
 * mapeamento → gravar); a diferença está no nome do bloco de leitura (`plano` ou `leitura`).
 */

const finding = z.object({
  codigo: z.string(),
  linha: z.number().nullable().optional(),
  codigo_cci: z.string().nullable().optional(),
  mensagem: z.string(),
});

const report = z.object({
  recusa: z.object({ codigo: z.string(), mensagem: z.string() }).nullable(),
  data_base: z.string().nullable(),
  totais: z.record(z.string(), z.number().nullable()),
  achados: z.array(finding),
});

export const uploadAnalysisSchema = z.object({
  arquivo: z.object({ nome: z.string(), sha256: z.string(), tamanho_bytes: z.number() }),
  colunas: z.array(z.string()),
  formato: z.enum(['parcelas', 'mensal']).nullable().optional(),
  problema_no_formato: z.string().nullable().optional(),
  campos: z.array(z.object({ campo: z.string(), rotulo: z.string(), obrigatorio: z.boolean() })),
  mapeamento: z.record(z.string(), z.string()),
  origem_do_mapeamento: z.enum(['confirmado', 'lembrado', 'sugerido']),
  problema_no_mapeamento: z.string().nullable(),
  plano: report.nullable().optional(),
  leitura: report.nullable().optional(),
});
export type UploadAnalysis = z.infer<typeof uploadAnalysisSchema>;

export const uploadOutcomeSchema = z.object({
  situacao: z.enum(['importado', 'sem_mudanca']),
  lote_id: z.string().optional(),
  fatos: z.object({ abertos: z.number(), fechados: z.number() }).optional(),
});
export type UploadOutcome = z.infer<typeof uploadOutcomeSchema>;

export const uploadBatchesSchema = z.object({
  lotes: z.array(
    z.object({
      id: z.string(),
      data_referencia: z.string(),
      recebido_em: z.string(),
      recebido_por: z.string().nullable(),
      arquivo: z
        .object({
          nome: z.string(),
          sha256: z.string(),
          tamanho_bytes: z.number(),
          formato: z.string().optional(),
        })
        .nullable(),
      totais: z.record(z.string(), z.unknown()),
      achados: z.array(finding),
    })
  ),
});
export type UploadBatches = z.infer<typeof uploadBatchesSchema>;
export type UploadBatch = UploadBatches['lotes'][number];

export const paymentsSeriesSchema = z.object({
  versao: z.string(),
  veiculo: z.string().nullable(),
  veiculos: z.array(z.string()),
  recebimentos: z.object({
    pontos: z.array(z.object({ mes: z.string(), valor: z.number(), conhecido: z.boolean() })),
    media: z.number().nullable(),
    media_sobre_meses: z.number(),
    total: z.number(),
  }),
  rastro: z.object({
    pontos: z.array(
      z.object({
        mes: z.string(),
        pago: z.number(),
        em_aberto: z.number(),
        pct_pago: z.number(),
        pct_em_aberto: z.number(),
      })
    ),
  }),
  cobertura: z.array(
    z.object({
      veiculo: z.string(),
      primeiro_mes: z.string(),
      ultimo_mes: z.string(),
      meses_com_dado: z.number(),
      meses_sem_dado: z.array(z.string()),
    })
  ),
});
export type PaymentsSeries = z.infer<typeof paymentsSeriesSchema>;
