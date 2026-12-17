/**
 * Vocabulário do cadastro de instrumentos (ADR 0005).
 *
 * O instrumento é o papel (o CRI, a cota, a LFT), independente de quem o detém. Ele tem
 * identidade própria (UUID); ISIN, código CETIP, ticker e os nomes que cada fonte usa são
 * correspondências, com fonte e vigência.
 */

/** Categoria de mercado. Herdada do sistema anterior (pacote cadastro-mestre, §29). */
export const INSTRUMENT_CATEGORIES = [
  'cri',
  'cra',
  'debenture',
  'ccb',
  'cci',
  'nota_comercial',
  'titulo_bancario',
  'credito_outro',
  'titulo_publico',
  'cota_fidc',
  'cota_fii',
  'cota_fundo',
  'acao',
  'participacao',
  'opcao',
  'derivativo',
  'imovel',
  'caixa',
] as const;
export type InstrumentCategory = (typeof INSTRUMENT_CATEGORIES)[number];

/** Molde econômico: como o papel gera valor. É ele que decide os campos e os motores. */
export const INSTRUMENT_MOLDS = [
  'fluxo_programado',
  'participacao_listada',
  'cota_de_fundo',
  'derivativo',
  'ativo_real_e_privado',
  'caixa_e_financiamento',
] as const;
export type InstrumentMold = (typeof INSTRUMENT_MOLDS)[number];

/** O molde de cada categoria (pacote cadastro-mestre, "Divergências", item 1). */
export const MOLD_OF_CATEGORY: Record<InstrumentCategory, InstrumentMold> = {
  cri: 'fluxo_programado',
  cra: 'fluxo_programado',
  debenture: 'fluxo_programado',
  ccb: 'fluxo_programado',
  cci: 'fluxo_programado',
  nota_comercial: 'fluxo_programado',
  titulo_bancario: 'fluxo_programado',
  credito_outro: 'fluxo_programado',
  titulo_publico: 'fluxo_programado',
  acao: 'participacao_listada',
  cota_fidc: 'cota_de_fundo',
  cota_fii: 'cota_de_fundo',
  cota_fundo: 'cota_de_fundo',
  opcao: 'derivativo',
  derivativo: 'derivativo',
  imovel: 'ativo_real_e_privado',
  participacao: 'ativo_real_e_privado',
  caixa: 'caixa_e_financiamento',
};

/**
 * Tipos de identificador, fontes e classes de ativo: regras da identidade, compartilhadas
 * com a ingestão (`shared/domain/identity`).
 */
export {
  DATA_SOURCES,
  IDENTIFIER_KINDS,
  type AnbimaAssetClass,
  type DataSource,
  type IdentifierKind,
} from '@shared/domain/identity/types';

// Os tipos moram em `shared` (o Cadastro e a Governança leem a mesma lista).
export {
  INSTRUMENT_DOCUMENT_TYPES,
  INSTRUMENT_DOCUMENT_TYPE_LABELS,
  type InstrumentDocumentType,
} from '@shared/domain/subjectDocuments';
