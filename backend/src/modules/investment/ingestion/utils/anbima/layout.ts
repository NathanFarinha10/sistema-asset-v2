/**
 * O leiaute ANBIMA 4.01 que este leitor conhece, declarado campo a campo.
 *
 * "Coluna se acha pelo nome; leiaute desconhecido é exceção, não tentativa" (AGENTS.md,
 * regra de dado 4). O sistema anterior lia só o que conhecia e **ignorava o resto em
 * silêncio** (pacote, Armadilha 4): aqui o que não está declarado vira achado.
 *
 * Mudou um campo, um tipo ou um bloco? Suba `PARSER_VERSION`: cada execução grava a versão
 * que leu o arquivo (ADR 0007).
 */

export const ANBIMA_SOURCE = 'xml_anbima';
export const DAILY_XML_SOURCE = 'xml_gestao_diaria';
export const ANBIMA_LAYOUT = 'arquivoposicao_4_01';
export const PARSER_VERSION = '1.0.0';

export type FieldKind = 'text' | 'number' | 'date';

export type BlockLayout = Readonly<Record<string, FieldKind>>;

const BOND_FIELDS = {
  isin: 'text',
  codativo: 'text',
  dtemissao: 'date',
  dtoperacao: 'date',
  dtvencimento: 'date',
  qtdisponivel: 'number',
  qtgarantia: 'number',
  pucompra: 'number',
  puvencimento: 'number',
  puposicao: 'number',
  puemissao: 'number',
  principal: 'number',
  tributos: 'number',
  valorfindisp: 'number',
  valorfinemgar: 'number',
  coupom: 'number',
  indexador: 'text',
  percindex: 'number',
  caracteristica: 'text',
  percprovcred: 'number',
  classeoperacao: 'text',
  idinternoativo: 'text',
  nivelrsc: 'text',
} as const satisfies BlockLayout;

export const HEADER_LAYOUT = {
  isin: 'text',
  cnpj: 'text',
  nome: 'text',
  dtposicao: 'date',
  nomeadm: 'text',
  cnpjadm: 'text',
  nomegestor: 'text',
  cnpjgestor: 'text',
  nomecustodiante: 'text',
  cnpjcustodiante: 'text',
  valorcota: 'number',
  quantidade: 'number',
  patliq: 'number',
  valorativos: 'number',
  valorreceber: 'number',
  valorpagar: 'number',
  vlcotasemitir: 'number',
  vlcotasresgatar: 'number',
  codanbid: 'text',
  tipofundo: 'text',
  // Do leiaute, sem uso hoje: conhecidos para não virarem aviso.
  cnpb: 'text',
  nivelrsc: 'text',
} as const satisfies BlockLayout;

/** Sem eles a classe, o dia ou as conferências não existem. */
export const HEADER_REQUIRED = [
  'cnpj',
  'dtposicao',
  'valorcota',
  'quantidade',
  'patliq',
  'valorativos',
] as const;

export const REPO_LAYOUT = {
  dtretorno: 'date',
  puretorno: 'number',
  indexadorcomp: 'text',
  perindexcomp: 'number',
  txoperacao: 'number',
  classecomp: 'text',
} as const satisfies BlockLayout;

/** Blocos de linha de ativo e os campos de cada um (pacote, "Tags lidas por bloco"). */
export const LINE_LAYOUTS = {
  titpublico: BOND_FIELDS,
  titprivado: { ...BOND_FIELDS, cnpjemissor: 'text' },
  acoes: {
    isin: 'text',
    codativo: 'text',
    qtdisponivel: 'number',
    lote: 'number',
    qtgarantia: 'number',
    valorfindisp: 'number',
    valorfinemgar: 'number',
    tributos: 'number',
    puposicao: 'number',
    percprovcred: 'number',
    tpconta: 'text',
    classeoperacao: 'text',
    dtvencalug: 'date',
    txalug: 'number',
    cnpjinter: 'text',
  },
  opcoesacoes: {
    isin: 'text',
    codativo: 'text',
    ativobase: 'text',
    qtdisponivel: 'number',
    valorfinanceiro: 'number',
    precoexercicio: 'number',
    dtvencimento: 'date',
    classeoperacao: 'text',
    tributos: 'number',
    puposicao: 'number',
    premio: 'number',
    percprovcred: 'number',
    tpconta: 'text',
    hedge: 'text',
    tphedge: 'text',
  },
  cotas: {
    isin: 'text',
    cnpjfundo: 'text',
    qtdisponivel: 'number',
    qtgarantia: 'number',
    puposicao: 'number',
    tributos: 'number',
  },
  caixa: {
    isininstituicao: 'text',
    tpconta: 'text',
    saldo: 'number',
    nivelrsc: 'text',
  },
  imoveis: {
    logradouro: 'text',
    numero: 'text',
    complemento: 'text',
    cidade: 'text',
    estado: 'text',
    cep: 'text',
    nomecomercial: 'text',
    percpart: 'number',
    valorcontabil: 'number',
    valoravaliacao: 'number',
    aluguelcontratado: 'number',
    aluguelatrasado: 'number',
    tipoimovel: 'text',
    tipouso: 'text',
    matricula: 'text',
  },
} as const satisfies Record<string, BlockLayout>;

export const PROVISION_LAYOUT = {
  codprov: 'text',
  credeb: 'text',
  dt: 'date',
  valor: 'number',
} as const satisfies BlockLayout;

export const EXPENSES_LAYOUT = {
  txadm: 'number',
  tributos: 'number',
  perctaxaadm: 'number',
  txperf: 'text',
  vltxperf: 'number',
  perctxperf: 'number',
  percindex: 'number',
  outtax: 'number',
  indexador: 'text',
} as const satisfies BlockLayout;

export const OTHER_EXPENSE_LAYOUT = {
  coddesp: 'text',
  valor: 'number',
} as const satisfies BlockLayout;

export const BROKERAGE_LAYOUT = {
  cnpjcorretora: 'text',
  tpcorretora: 'text',
  numope: 'number',
  vlbov: 'number',
  vlrepassebov: 'number',
  vlbmf: 'number',
  vlrepassebmf: 'number',
  vloutbolsas: 'number',
  vlrepasseoutbol: 'number',
} as const satisfies BlockLayout;

/**
 * Blocos do leiaute 4.01 que este leitor ainda não lê. Nenhum dos 501 arquivos do sistema
 * anterior gravou linha deles, mas o leitor antigo os teria ignorado em silêncio. Se
 * chegarem, o `<fundo>` não é publicado até alguém escrever o leitor.
 */
export const BLOCKS_WITHOUT_READER = new Set(['swap', 'termo', 'futuro']);
