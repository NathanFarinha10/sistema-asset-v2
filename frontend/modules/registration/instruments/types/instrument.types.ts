/**
 * Vocabulário do cadastro de instrumentos na tela. Os valores são os da API
 * (`/registration/instruments`); os rótulos são o que a pessoa lê.
 */

export const CATEGORY_LABELS = {
  cri: 'CRI',
  cra: 'CRA',
  debenture: 'Debênture',
  ccb: 'CCB',
  cci: 'CCI',
  nota_comercial: 'Nota comercial',
  titulo_bancario: 'Título bancário',
  credito_outro: 'Outro crédito',
  titulo_publico: 'Título público',
  cota_fidc: 'Cota de FIDC',
  cota_fii: 'Cota de FII',
  cota_fundo: 'Cota de fundo',
  acao: 'Ação',
  participacao: 'Participação societária',
  opcao: 'Opção',
  derivativo: 'Derivativo',
  imovel: 'Imóvel',
  caixa: 'Caixa',
} as const;
export type InstrumentCategory = keyof typeof CATEGORY_LABELS;
export const INSTRUMENT_CATEGORIES = Object.keys(CATEGORY_LABELS) as InstrumentCategory[];

export const MOLD_LABELS = {
  fluxo_programado: 'Fluxo programado',
  participacao_listada: 'Participação listada',
  cota_de_fundo: 'Cota de fundo',
  derivativo: 'Derivativo',
  ativo_real_e_privado: 'Ativo real e privado',
  caixa_e_financiamento: 'Caixa e financiamento',
} as const;
export type InstrumentMold = keyof typeof MOLD_LABELS;

export const IDENTIFIER_KIND_LABELS = {
  isin: 'ISIN',
  cetip: 'Código CETIP',
  ticker: 'Ticker',
  matricula: 'Matrícula',
  selic_vencimento: 'Tipo SELIC e vencimento',
  rotulo_fonte: 'Nome na fonte',
} as const;
export type IdentifierKind = keyof typeof IDENTIFIER_KIND_LABELS;

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
  manual: 'Manual',
  sistema_anterior: 'Sistema anterior',
  gerado_na_carga: 'Gerado na carga',
  derivado_da_categoria: 'Derivado da categoria',
};

export const ISSUE_LABELS = {
  sem_identificador: 'Sem identificador',
  uniao_pendente: 'União a decidir',
  cota_sem_cnpj: 'Cota sem CNPJ',
} as const;
export type QualityIssue = keyof typeof ISSUE_LABELS;
export const QUALITY_ISSUES = Object.keys(ISSUE_LABELS) as QualityIssue[];

/** O filtro de pendência da tela: `todos` mostra tudo; o padrão é "com pendência". */
export type IssueFilter = 'todos' | 'com_pendencia' | QualityIssue;

export const UNION_REASON_LABELS: Record<string, string> = {
  mesmo_rotulo: 'Mesmo nome na mesma fonte',
  mesma_classe_pelo_nome: 'Mesma classe pelo nome',
  classe_a_confirmar: 'Classe a confirmar pela cota do dia',
};

/** O nome de um campo do cadastro na gaveta de proveniência. */
export const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  category: 'Categoria',
  mold: 'Molde',
  desk: 'Mesa',
  issuerCnpj: 'CNPJ do emissor',
};
