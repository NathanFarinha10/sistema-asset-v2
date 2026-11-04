/**
 * O XML de posição ANBIMA (`arquivoposicao_4_01`) como o parser o lê.
 *
 * Os nomes dos campos seguem as tags do leiaute, de propósito: é o contrato da fonte, e
 * quem confere o arquivo lê os mesmos nomes. Números já vêm como `number` e datas
 * `aaaammdd` como `aaaa-mm-dd`. Origem: pacote ingestao-xml-anbima, `anbima-types`.
 */

/** Bloco do XML de onde a linha veio. */
export const ANBIMA_LINE_BLOCKS = [
  'titpublico',
  'titprivado',
  'acoes',
  'opcoesacoes',
  'cotas',
  'caixa',
  'imoveis',
] as const;
export type AnbimaLineBlock = (typeof ANBIMA_LINE_BLOCKS)[number];

/** Natureza da operação (`classeoperacao`): C comprada, V vendida, T tomada em aluguel. */
export type AnbimaOperation = 'C' | 'V' | 'T';

export interface AnbimaHeader {
  isin: string | null;
  cnpj: string;
  nome: string | null;
  dtposicao: string;
  nomeadm: string | null;
  cnpjadm: string | null;
  nomegestor: string | null;
  cnpjgestor: string | null;
  nomecustodiante: string | null;
  cnpjcustodiante: string | null;
  valorcota: number;
  quantidade: number;
  patliq: number;
  valorativos: number;
  valorreceber: number | null;
  valorpagar: number | null;
  /** Cotas a emitir e a resgatar: entram na identidade do PL e são guardadas (Armadilha 7). */
  vlcotasemitir: number | null;
  vlcotasresgatar: number | null;
  codanbid: string | null;
  tipofundo: string | null;
}

export interface AnbimaProvision {
  codprov: string | null;
  credeb: 'C' | 'D' | null;
  dt: string | null;
  valor: number | null;
}

export interface AnbimaExpenses {
  txadm: number | null;
  tributos: number | null;
  perctaxaadm: number | null;
  txperf: string | null;
  vltxperf: number | null;
  perctxperf: number | null;
  percindex: number | null;
  outtax: number | null;
  indexador: string | null;
}

export interface AnbimaOtherExpense {
  coddesp: string | null;
  valor: number | null;
}

/** Bloco lido como veio: os campos conhecidos, em texto, para guardar e conferir. */
export type RawBlock = Record<string, string>;

/** Uma linha de ativo do arquivo, ainda no formato do bloco. */
export interface AnbimaLine {
  block: AnbimaLineBlock;
  /** Posição da linha no `<fundo>` (a partir de 1). O arquivo não tem id de linha. */
  order: number;
  fields: RawBlock;
  /** `<compromisso>` aninhado em título público ou privado. */
  repo: RawBlock | null;
}

/** Um `<fundo>` do arquivo, que é uma classe (regra 1 do pacote). */
export interface AnbimaFundBlock {
  header: AnbimaHeader;
  /** O header em texto, como veio, para guardar e conferir. */
  headerFields: RawBlock;
  lines: AnbimaLine[];
  provisions: AnbimaProvision[];
  expenses: AnbimaExpenses | null;
  otherExpenses: AnbimaOtherExpense[];
  /** Corretagem: informativa, não entra no PL; guardada como veio. */
  brokerage: RawBlock[];
}

/** Linha normalizada: o modelo comum de toda fonte de carteira. */
export interface NormalizedLine {
  block: AnbimaLineBlock;
  order: number;
  code: string | null;
  isin: string | null;
  description: string;
  /** CNPJ do emissor (título privado) ou do fundo investido (cota). */
  issuerCnpj: string | null;
  indexer: string | null;
  maturity: string | null;
  quantity: number | null;
  unitPrice: number | null;
  /** Valor com o sinal da operação: V negativa, T zero (regra 3). */
  marketValue: number;
  /** `null` quando o arquivo não informa; conta como comprada. */
  operation: AnbimaOperation | null;
  /** Valor de face, sem sinal. */
  notional: number;
  /** PDD em percentual (`percprovcred`). */
  provisionPct: number | null;
  riskLevel: string | null;
}
