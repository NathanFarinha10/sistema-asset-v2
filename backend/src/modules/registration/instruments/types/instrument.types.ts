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
 * Tipos de identificador da tabela de correspondência.
 *
 * - `isin`, `cetip`, `ticker`, `matricula`: códigos de mercado ou de registro.
 * - `selic_vencimento`: título público sem ISIN conhecido, pelo tipo SELIC e o vencimento
 *   (`210100|2026-09-01`).
 * - `rotulo_fonte`: o nome que uma fonte dá ao papel (o bloco da memória de cálculo). Só
 *   vale para aquela fonte.
 */
export const IDENTIFIER_KINDS = [
  'isin',
  'cetip',
  'ticker',
  'matricula',
  'selic_vencimento',
  'rotulo_fonte',
] as const;
export type IdentifierKind = (typeof IDENTIFIER_KINDS)[number];

/** De onde veio o dado. */
export const DATA_SOURCES = [
  'xml_anbima',
  'memoria_de_calculo',
  'manual',
  'sistema_anterior',
] as const;
export type DataSource = (typeof DATA_SOURCES)[number];

/** Classe de ativo como o leiaute ANBIMA (e o sistema anterior) a chama. */
export type AnbimaAssetClass =
  | 'titpublico'
  | 'titprivado'
  | 'acoes'
  | 'opcoes'
  | 'cotas'
  | 'imoveis'
  | 'caixa'
  | 'swap'
  | 'termo'
  | 'futuro'
  | 'outros';
