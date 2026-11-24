/**
 * Vocabulário da identidade de um papel (ADR 0005), compartilhado pelo cadastro mestre e
 * pela ingestão: os dois precisam derivar e casar identificadores com as mesmas regras.
 */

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
  'servicer',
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
