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

/** As mesas, com os mesmos ids da navegação (`docs/plano/navegacao.json`). */
export const DESKS = [
  'credito',
  'real-estate',
  'renda-fixa',
  'renda-variavel',
  'derivativos',
] as const;
export type Desk = (typeof DESKS)[number];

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
 * Mesa de partida de cada categoria; o cadastro pode trocar a de um instrumento. Diferente
 * do sistema anterior, opção e derivativo vão para a mesa de derivativos, que lá não existia.
 */
export const DESK_OF_CATEGORY: Record<InstrumentCategory, Desk> = {
  cri: 'credito',
  cra: 'credito',
  debenture: 'credito',
  ccb: 'credito',
  cci: 'credito',
  nota_comercial: 'credito',
  credito_outro: 'credito',
  cota_fidc: 'credito',
  imovel: 'real-estate',
  cota_fii: 'real-estate',
  // Participação fora de bolsa, aqui, é SPE ou incorporadora.
  participacao: 'real-estate',
  titulo_publico: 'renda-fixa',
  titulo_bancario: 'renda-fixa',
  caixa: 'renda-fixa',
  cota_fundo: 'renda-variavel',
  acao: 'renda-variavel',
  opcao: 'derivativos',
  derivativo: 'derivativos',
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

/** Os tipos de documento do instrumento (aba Documentos, pedido do usuário de 16/11/2026). */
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
