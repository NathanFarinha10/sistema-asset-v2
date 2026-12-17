/**
 * Os documentos do fundo (27/11/2026), na aba Documentos do Cadastro › Fundos: regulamento,
 * contratos, atas, comunicados, políticas, laudos. Guardam-se na tabela `fund_documents`, a mesma
 * dos documentos de fundo da Agenda; o grupo sai do tipo. Funções puras.
 */

export const COMMUNICATION_TYPES = [
  'fato_relevante',
  'comunicado_mercado',
  'convocacao',
  'ata_assembleia',
  'aviso_cotistas',
  'informe',
  'relatorio_gerencial',
  'outro_comunicado',
] as const;

export const MANAGEMENT_TYPES = [
  'regulamento',
  'contrato_administracao',
  'contrato_gestao',
  'contrato_custodia',
  'contrato_escrituracao',
  'contrato_distribuicao',
  'contrato_consultoria',
  'contrato_outro',
  'politica',
  'parecer_auditoria',
  'laudo',
  'outro_documento',
] as const;

export const FUND_DOCUMENT_TYPES = [...COMMUNICATION_TYPES, ...MANAGEMENT_TYPES] as const;
export type FundDocumentType = (typeof FUND_DOCUMENT_TYPES)[number];
export type FundDocumentGroup = 'comunicado' | 'gestao';

/** O grupo sai do tipo e nunca é escolhido à parte. */
export const groupOfDocumentType = (type: FundDocumentType): FundDocumentGroup =>
  (COMMUNICATION_TYPES as readonly string[]).includes(type) ? 'comunicado' : 'gestao';

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
export const ALLOWED_FILE_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export {
  EXPIRING_DAYS,
  validityOf as documentState,
  type DocumentValidity as DocumentState,
} from '@shared/domain/fundDocuments';
