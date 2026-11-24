import { z } from 'zod';

/**
 * A ficha por tipo do instrumento (`GET /registration/instruments/:id/profile`) e os documentos
 * (`GET /registration/instruments/:id/documents`). O catálogo de campos vem da API: a tela só
 * desenha o que ela manda.
 */

export const PROFILE_FIELD_TYPES = [
  'text',
  'longtext',
  'cnpj',
  'date',
  'integer',
  'decimal',
  'money',
  'percent',
  'enum',
  'boolean',
] as const;
export type ProfileFieldType = (typeof PROFILE_FIELD_TYPES)[number];

const fieldSchema = z.object({
  chave: z.string(),
  nome: z.string(),
  tipo: z.enum(PROFILE_FIELD_TYPES),
  opcoes: z.array(z.object({ id: z.string(), nome: z.string() })).nullable(),
  dica: z.string().nullable(),
});
export type ProfileField = z.infer<typeof fieldSchema>;

export const profileValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type ProfileValue = z.infer<typeof profileValueSchema>;

export const profileResponseSchema = z.object({
  ficha: z.object({
    categoria: z.string(),
    tem_ficha: z.boolean(),
    vigente_desde: z.string().nullable(),
    grupos: z.array(z.object({ id: z.string(), nome: z.string(), campos: z.array(fieldSchema) })),
    valores: z.record(z.string(), profileValueSchema),
    fontes: z.record(
      z.string(),
      z.object({ fonte: z.string(), autor: z.string().nullable(), em: z.string() })
    ),
  }),
});
export type InstrumentProfile = z.infer<typeof profileResponseSchema>['ficha'];

export const documentsResponseSchema = z.object({
  documentos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      tipo_nome: z.string(),
      titulo: z.string(),
      data_ref: z.string(),
      validade: z.string().nullable(),
      arquivo: z.string(),
      tamanho: z.number(),
      enviado_por: z.string().nullable(),
      enviado_em: z.string(),
      retirado_em: z.string().nullable(),
      retirado_por: z.string().nullable(),
      motivo_retirada: z.string().nullable(),
    })
  ),
});
export type InstrumentDocument = z.infer<typeof documentsResponseSchema>['documentos'][number];

export const INSTRUMENT_DOCUMENT_TYPES = [
  'termo_securitizacao',
  'escritura_emissao',
  'escritura_cci',
  'contrato_cessao',
  'contrato_garantia',
  'laudo_avaliacao',
  'relatorio_rating',
  'relatorio_agente_fiduciario',
  'ata_assembleia',
  'outro',
] as const;
export type InstrumentDocumentType = (typeof INSTRUMENT_DOCUMENT_TYPES)[number];

export const INSTRUMENT_DOCUMENT_TYPE_LABELS: Record<InstrumentDocumentType, string> = {
  termo_securitizacao: 'Termo de securitização',
  escritura_emissao: 'Escritura de emissão',
  escritura_cci: 'Escritura de CCI',
  contrato_cessao: 'Contrato de cessão',
  contrato_garantia: 'Contrato de garantia',
  laudo_avaliacao: 'Laudo de avaliação',
  relatorio_rating: 'Relatório de rating',
  relatorio_agente_fiduciario: 'Relatório do agente fiduciário',
  ata_assembleia: 'Ata de assembleia',
  outro: 'Outro',
};

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

export const documentFormSchema = z
  .object({
    tipo: z.enum(INSTRUMENT_DOCUMENT_TYPES),
    titulo: z.string().trim().min(1, 'Dê um título ao documento.').max(200),
    data_ref: z.string().regex(isoDay, 'Informe a data do documento.'),
    validade: z.string().regex(isoDay).or(z.literal('')),
  })
  .refine((form) => !form.validade || form.validade >= form.data_ref, {
    message: 'A validade é anterior à data do documento.',
  });
export type DocumentForm = z.input<typeof documentFormSchema>;

/** As categorias que já têm ficha própria (espelho de `utils/profileFields` da API). */
export const PROFILE_CATEGORIES = [
  'cri',
  'cra',
  'debenture',
  'ccb',
  'cci',
  'nota_comercial',
  'imovel',
  'participacao',
];
