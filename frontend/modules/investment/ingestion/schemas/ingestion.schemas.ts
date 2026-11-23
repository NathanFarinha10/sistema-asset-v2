import { z } from 'zod';

/** Respostas de `/investment/ingestion`, validadas na borda. */

export const findingSchema = z.object({
  codigo: z.string(),
  severidade: z.enum(['erro', 'aviso']),
  caminho: z.string(),
  mensagem: z.string(),
  valor: z.string().nullable(),
  detalhes: z.record(z.string(), z.unknown()).nullable(),
});
export type Finding = z.infer<typeof findingSchema>;

const runRefSchema = z.object({
  id: z.string(),
  situacao: z.string(),
  motivo: z.string(),
});

const fileItemSchema = z.object({
  id: z.string(),
  nome: z.string(),
  fonte: z.string(),
  sha256: z.string(),
  tamanho_bytes: z.number(),
  recebido_em: z.string(),
  recebido_por: z.string().nullable(),
  ultima_execucao: runRefSchema.nullable(),
  carteiras: z.number(),
  pendentes: z.number(),
  nao_conciliadas: z.number(),
  achados: z.number(),
  tem_erro_de_leitura: z.boolean().optional(),
  tem_aviso_de_valores: z.boolean().optional(),
  fundos: z.array(z.object({ cnpj: z.string(), nome_no_arquivo: z.string().nullable() })),
  primeira_data: z.string().nullable(),
  ultima_data: z.string().nullable(),
});
export type FileItem = z.infer<typeof fileItemSchema>;

export const fileListResponseSchema = z.object({
  arquivos: z.array(fileItemSchema),
  contagens: z.object({
    com_pendente: z.number(),
    com_achado: z.number(),
    nao_concilia: z.number(),
    recusado: z.number(),
  }),
  total_recebidos: z.number(),
  limite: z.number(),
});
export type FileListResponse = z.infer<typeof fileListResponseSchema>;

const checkSchema = z.object({
  id: z.string(),
  rotulo: z.string(),
  esperado: z.number(),
  obtido: z.number(),
  diferenca: z.number(),
  fecha: z.boolean(),
  severidade: z.enum(['erro', 'aviso']),
});
export type Check = z.infer<typeof checkSchema>;

const positionHeaderSchema = z.object({
  id: z.string(),
  indice: z.number(),
  fundo_cnpj: z.string(),
  fundo_id: z.string().nullable(),
  classe_id: z.string().nullable(),
  nome_no_arquivo: z.string().nullable(),
  isin_header: z.string().nullable(),
  data: z.string(),
  situacao: z.enum(['publicada', 'pendente']),
  classe_casada_por: z.string(),
  vigente: z.boolean(),
  conhecido_desde: z.string(),
  conhecido_ate: z.string().nullable(),
  administrador: z.string().nullable(),
  tipo_anbima: z.string().nullable(),
  cota: z.number().nullable(),
  quantidade_de_cotas: z.number().nullable(),
  pl: z.number().nullable(),
  ativos: z.number().nullable(),
  a_receber: z.number().nullable(),
  a_pagar: z.number().nullable(),
  cotas_a_emitir: z.number().nullable(),
  cotas_a_resgatar: z.number().nullable(),
  concilia: z.boolean(),
  conferencias: z.array(checkSchema),
  achados: z.array(findingSchema),
  fonte: z.string(),
  reconstrucao: z.boolean(),
  sistema_anterior: z.record(z.string(), z.unknown()).nullable(),
});

const runSchema = z.object({
  id: z.string(),
  situacao: z.string(),
  motivo: z.string(),
  leiaute: z.string(),
  versao_do_leitor: z.string(),
  gerador: z.string().nullable(),
  iniciada_em: z.string(),
  terminada_em: z.string().nullable(),
  achados: z.array(findingSchema),
});

export const fileDetailResponseSchema = z.object({
  arquivo: fileItemSchema.extend({
    conteudo: z.string(),
    execucoes: z.array(runSchema),
    carteiras_mostradas_limite: z.number(),
    carteiras_total: z.number(),
    carteiras: z.array(positionHeaderSchema.extend({ linhas: z.number(), provisoes: z.number() })),
  }),
});
export type FileDetail = z.infer<typeof fileDetailResponseSchema>['arquivo'];
export type FilePosition = FileDetail['carteiras'][number];

export const positionDetailResponseSchema = z.object({
  carteira: positionHeaderSchema.extend({
    arquivo: z.object({ id: z.string(), nome: z.string() }),
    execucao_id: z.string(),
    linhas: z.array(
      z.object({
        ordem: z.number(),
        bloco: z.string(),
        codigo: z.string().nullable(),
        isin: z.string().nullable(),
        descricao: z.string(),
        emissor_cnpj: z.string().nullable(),
        indexador: z.string().nullable(),
        vencimento: z.string().nullable(),
        quantidade: z.number().nullable(),
        pu: z.number().nullable(),
        valor: z.number().nullable(),
        face: z.number().nullable(),
        operacao: z.string().nullable(),
        pdd: z.number().nullable(),
        exposicao: z.string(),
        instrumento_id: z.string().nullable(),
      })
    ),
    provisoes: z.array(
      z.object({
        ordem: z.number(),
        codigo: z.string().nullable(),
        sentido: z.string().nullable(),
        data: z.string().nullable(),
        valor: z.number().nullable(),
      })
    ),
  }),
});
export type PositionDetail = z.infer<typeof positionDetailResponseSchema>['carteira'];

const summaryPositionSchema = z.object({
  indice: z.number(),
  fundo_cnpj: z.string(),
  nome_no_arquivo: z.string().nullable().optional(),
  isin_header: z.string().nullable(),
  data: z.string(),
  situacao: z.enum(['publicada', 'pendente']),
  classe_casada_por: z.string(),
  concilia: z.boolean(),
  conferencias: z.array(checkSchema).default([]),
  linhas: z.number(),
  achados: z.array(findingSchema),
});
export type SummaryPosition = z.infer<typeof summaryPositionSchema>;

export const previewResponseSchema = z.object({
  previa: z.object({
    nome: z.string(),
    sha256: z.string(),
    tamanho_bytes: z.number(),
    ja_recebido: z.object({ arquivo_id: z.string(), nome: z.string() }).nullable(),
    situacao: z.enum(['lido', 'recusado']),
    gerador: z.string().nullable(),
    achados_do_arquivo: z.array(findingSchema),
    carteiras: z.array(summaryPositionSchema),
  }),
});
export type Preview = z.infer<typeof previewResponseSchema>['previa'];

export const sendResponseSchema = z.object({
  envio: z.object({
    arquivo_id: z.string(),
    sha256: z.string(),
    ja_recebido: z.boolean(),
    execucao_id: z.string().nullable(),
    situacao_da_execucao: z.string().nullable(),
    achados_do_arquivo: z.array(findingSchema),
    carteiras: z.array(summaryPositionSchema),
    versoes_substituidas: z.number(),
  }),
});
export type SendResult = z.infer<typeof sendResponseSchema>['envio'];
