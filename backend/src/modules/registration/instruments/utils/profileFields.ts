import { isValidCnpj } from '@shared/domain/cnpj';

/**
 * A ficha por tipo do instrumento (pedido do usuário de 16/11/2026): os campos próprios de cada
 * categoria, definidos aqui e não no banco (a tabela guarda `{ campo: valor }`). Cada campo pode
 * ser `essential`: é o que o Resumo da ficha mostra para aquele tipo de ativo. A família de
 * crédito tem uma base comum (emissão, remuneração, partes, garantias e rating) e os
 * campos de cada tipo (a securitizadora e o regime fiduciário do CRI e do CRA, a espécie da
 * debênture…). Ponto de partida: a ficha de crédito do sistema anterior (pacote cadastro-mestre,
 * `credito-monitor-types`), ampliada com a proposta aprovada pelo usuário.
 */

export type ProfileFieldType =
  | 'text'
  | 'longtext'
  | 'cnpj'
  | 'date'
  | 'integer'
  | 'decimal'
  | 'money'
  | 'percent'
  | 'enum'
  | 'boolean';

/** Quando o campo se aplica: o campo `field` tem (`in`) ou não tem (`notIn`) um destes valores. */
export interface AppliesWhen {
  field: string;
  in?: string[];
  notIn?: string[];
}

export interface ProfileField {
  key: string;
  label: string;
  type: ProfileFieldType;
  options?: { id: string; label: string }[];
  hint?: string;
  /** Entra no Resumo da ficha: o essencial para reconhecer o papel desta categoria. */
  essential?: boolean;
  /**
   * Faixa aceita para número (inteiro, decimal, valor ou percentual). Sem `min`, o piso é zero;
   * sem `max`, o teto do percentual é 1000 e os demais não têm teto.
   */
  min?: number;
  max?: number;
  /** Todas valem ao mesmo tempo. Fora delas o campo não se aplica e fica em branco. */
  appliesWhen?: AppliesWhen[];
}

export interface ProfileGroup {
  id: string;
  label: string;
  fields: ProfileField[];
}

const opts = (pairs: [string, string][]) => pairs.map(([id, label]) => ({ id, label }));

const PERIODS = opts([
  ['mensal', 'Mensal'],
  ['trimestral', 'Trimestral'],
  ['semestral', 'Semestral'],
  ['anual', 'Anual'],
  ['no_vencimento', 'No vencimento'],
]);

/**
 * Os indexadores e a escala de rating são listas fechadas de propósito (pedido do usuário de
 * 4/12/2026): o que alimenta cálculo de outro setor (taxa média da carteira, rating médio,
 * prazo de liquidez) não pode ser texto livre. Percentual é sempre em pontos percentuais
 * (7,25 = 7,25%); prazo é sempre número de dias.
 */
const INDEXERS = opts([
  ['ipca', 'IPCA'],
  ['igpm', 'IGP-M'],
  ['incc', 'INCC'],
  ['cdi', 'CDI'],
  ['selic', 'Selic'],
  ['tr', 'TR'],
  ['pre', 'Prefixado'],
  ['outro', 'Outro'],
]);

/** O que faz o `percentual_indice` e o spread fazerem sentido: só com indexador. */
const WITH_INDEXER: AppliesWhen = { field: 'indexador', notIn: ['pre'] };

/** Escala nacional de rating, da melhor nota para a pior: a posição na lista é a ordem. */
export const RATING_SCALE = [
  'AAA',
  'AA+',
  'AA',
  'AA-',
  'A+',
  'A',
  'A-',
  'BBB+',
  'BBB',
  'BBB-',
  'BB+',
  'BB',
  'BB-',
  'B+',
  'B',
  'B-',
  'CCC',
  'CC',
  'C',
  'D',
] as const;

const DAY_BASES = opts([
  ['du_252', '252 dias úteis'],
  ['dc_365', '365 dias corridos'],
  ['dc_360', '360 dias corridos'],
]);

const UFS = opts(
  [
    'AC',
    'AL',
    'AP',
    'AM',
    'BA',
    'CE',
    'DF',
    'ES',
    'GO',
    'MA',
    'MT',
    'MS',
    'MG',
    'PA',
    'PB',
    'PR',
    'PE',
    'PI',
    'RJ',
    'RN',
    'RS',
    'RO',
    'RR',
    'SC',
    'SP',
    'SE',
    'TO',
  ].map((uf): [string, string] => [uf, uf]),
);

const BASE: ProfileGroup[] = [
  {
    id: 'emissao',
    label: 'Emissão',
    fields: [
      {
        key: 'emissao_numero',
        label: 'Número da emissão',
        type: 'integer',
        min: 1,
        hint: 'Ex.: 4 para a 4ª emissão',
      },
      { key: 'serie', label: 'Série', type: 'text' },
      { key: 'data_emissao', label: 'Data de emissão', type: 'date' },
      { key: 'data_vencimento', label: 'Data de vencimento', type: 'date' },
      { key: 'quantidade_emitida', label: 'Quantidade emitida', type: 'integer' },
      { key: 'valor_unitario_emissao', label: 'Valor nominal unitário na emissão', type: 'money' },
      { key: 'montante_emitido', label: 'Montante emitido', type: 'money' },
      {
        key: 'regime_oferta',
        label: 'Regime de oferta',
        type: 'enum',
        options: opts([
          ['cvm_160', 'CVM 160'],
          ['cvm_476', 'CVM 476'],
          ['cvm_400', 'CVM 400'],
          ['privada', 'Colocação privada'],
        ]),
      },
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração',
    fields: [
      { key: 'indexador', label: 'Indexador', type: 'enum', options: INDEXERS },
      {
        key: 'taxa',
        label: 'Taxa (% a.a.)',
        type: 'percent',
        min: -100,
        hint: 'Prefixado: a taxa do papel. Com indexador: o spread somado a ele (IPCA + 7% → 7).',
      },
      {
        key: 'percentual_indice',
        label: '% do indexador',
        type: 'percent',
        min: 0.01,
        appliesWhen: [WITH_INDEXER],
        hint: 'Ex.: 110 para 110% do CDI. Em branco vale 100%.',
      },
      { key: 'base_dias', label: 'Base de dias da taxa', type: 'enum', options: DAY_BASES },
      { key: 'periodicidade_juros', label: 'Pagamento de juros', type: 'enum', options: PERIODS },
      {
        key: 'amortizacao',
        label: 'Amortização',
        type: 'enum',
        options: opts([
          ['bullet', 'No vencimento (bullet)'],
          ['mensal', 'Mensal'],
          ['trimestral', 'Trimestral'],
          ['semestral', 'Semestral'],
          ['anual', 'Anual'],
          ['price', 'Tabela Price'],
          ['sac', 'SAC'],
          ['outra', 'Outra'],
        ]),
      },
      { key: 'carencia_meses', label: 'Carência (meses)', type: 'integer', max: 600 },
    ],
  },
  {
    id: 'partes',
    label: 'Partes',
    fields: [
      { key: 'devedor', label: 'Devedor ou cedente', type: 'text' },
      { key: 'devedor_cnpj', label: 'CNPJ do devedor ou cedente', type: 'cnpj' },
      { key: 'agente_fiduciario', label: 'Agente fiduciário', type: 'text' },
      { key: 'servicer', label: 'Servicer', type: 'text' },
      { key: 'custodiante', label: 'Custodiante', type: 'text' },
    ],
  },
  {
    id: 'garantias',
    label: 'Garantias',
    fields: [
      { key: 'alienacao_fiduciaria', label: 'Alienação fiduciária de imóvel', type: 'boolean' },
      { key: 'cessao_fiduciaria', label: 'Cessão fiduciária de recebíveis', type: 'boolean' },
      { key: 'fundo_reserva', label: 'Fundo de reserva', type: 'boolean' },
      { key: 'fundo_obras', label: 'Fundo de obras', type: 'boolean' },
      { key: 'coobrigacao', label: 'Coobrigação', type: 'boolean' },
      { key: 'aval_fianca', label: 'Aval ou fiança', type: 'boolean' },
      { key: 'razao_minima_garantia', label: 'Razão mínima de garantia (%)', type: 'percent' },
      { key: 'garantias_descricao', label: 'Descrição das garantias', type: 'longtext' },
    ],
  },
  {
    id: 'rating',
    label: 'Rating',
    fields: [
      {
        key: 'rating_agencia',
        label: 'Agência',
        type: 'enum',
        options: opts([
          ['sp', 'S&P'],
          ['fitch', 'Fitch'],
          ['moodys', "Moody's"],
          ['austin', 'Austin Rating'],
          ['sr', 'SR Rating'],
          ['liberum', 'Liberum'],
          ['outra', 'Outra'],
        ]),
      },
      {
        key: 'rating_nota',
        label: 'Nota (escala nacional)',
        type: 'enum',
        options: RATING_SCALE.map((note) => ({ id: note, label: note })),
        hint: 'Sem o prefixo "br": brAA- vale AA-. Na escala do Moody’s, use a nota equivalente.',
      },
      { key: 'rating_data', label: 'Data do rating', type: 'date' },
    ],
  },
];

const SECURITIZATION: ProfileField[] = [
  { key: 'securitizadora', label: 'Securitizadora', type: 'text' },
  { key: 'securitizadora_cnpj', label: 'CNPJ da securitizadora', type: 'cnpj' },
  {
    key: 'classe',
    label: 'Subclasse',
    type: 'enum',
    options: opts([
      ['unica', 'Única'],
      ['senior', 'Sênior'],
      ['mezanino', 'Mezanino'],
      ['subordinada', 'Subordinada'],
    ]),
  },
  { key: 'regime_fiduciario', label: 'Regime fiduciário', type: 'boolean' },
];

/** Os campos próprios de cada tipo, por grupo da base. */
const EXTRAS: Record<string, Partial<Record<string, ProfileField[]>>> = {
  cri: {
    emissao: SECURITIZATION,
    partes: [{ key: 'lastro', label: 'Lastro', type: 'text', hint: 'Ex.: CCI de contratos' }],
  },
  cra: {
    emissao: SECURITIZATION,
    partes: [{ key: 'lastro', label: 'Lastro', type: 'text', hint: 'Ex.: CDCA, CPR' }],
  },
  debenture: {
    emissao: [
      {
        key: 'especie',
        label: 'Espécie',
        type: 'enum',
        options: opts([
          ['quirografaria', 'Quirografária'],
          ['garantia_real', 'Com garantia real'],
          ['flutuante', 'Com garantia flutuante'],
          ['subordinada', 'Subordinada'],
        ]),
      },
      { key: 'incentivada', label: 'Incentivada (Lei 12.431)', type: 'boolean' },
      { key: 'conversivel', label: 'Conversível em ações', type: 'boolean' },
    ],
  },
  ccb: {
    partes: [{ key: 'credor_original', label: 'Instituição credora original', type: 'text' }],
  },
  cci: {
    emissao: [
      {
        key: 'tipo_cci',
        label: 'Tipo de CCI',
        type: 'enum',
        options: opts([
          ['integral', 'Integral'],
          ['fracionaria', 'Fracionária'],
        ]),
      },
    ],
    garantias: [
      { key: 'imovel_matricula', label: 'Matrícula do imóvel', type: 'text' },
      { key: 'cartorio', label: 'Cartório de registro', type: 'text' },
    ],
  },
  nota_comercial: {},
  // O crédito que não é de nenhum tipo acima também usa a base de crédito.
  credito_outro: {},
};

/**
 * A ficha do imóvel (pacote real-estate-assets): a unidade autônoma, com a matrícula, o
 * cartório e o que o sistema anterior guardava no cadastro dela. Tem grupos próprios, porque a
 * base de crédito não serve. Valores, status, propostas e fluxos não estão aqui: valor vem da
 * carteira, e o estado do imóvel deriva de eventos, não de um campo digitado.
 */
const REAL_ESTATE_GROUPS: ProfileGroup[] = [
  {
    id: 'identificacao',
    label: 'Identificação',
    fields: [
      { key: 'empreendimento', label: 'Empreendimento', type: 'text', hint: 'Ex.: Bella' },
      { key: 'torre', label: 'Torre ou bloco', type: 'text', hint: 'Ex.: Aurora' },
      { key: 'unidade', label: 'Unidade', type: 'text', hint: 'Ex.: 101' },
      { key: 'tipo_unidade', label: 'Tipo da unidade', type: 'text', hint: 'Ex.: Apartamento' },
      { key: 'area_total', label: 'Área total (m²)', type: 'decimal' },
    ],
  },
  {
    id: 'localizacao',
    label: 'Localização',
    fields: [
      { key: 'endereco', label: 'Endereço', type: 'text' },
      { key: 'cidade', label: 'Cidade', type: 'text' },
      { key: 'uf', label: 'UF', type: 'enum', options: UFS },
      { key: 'cep', label: 'CEP', type: 'text' },
    ],
  },
  {
    id: 'registro',
    label: 'Registro e documentação',
    fields: [
      {
        key: 'cartorio',
        label: 'Cartório de registro',
        type: 'text',
        hint: 'A matrícula só vale dentro do cartório',
      },
      { key: 'matricula_data', label: 'Matrícula atualizada em', type: 'date' },
      { key: 'certidao_onus_data', label: 'Certidão de ônus de', type: 'date' },
      { key: 'indisponivel', label: 'Indisponível', type: 'boolean' },
      {
        key: 'indisponibilidade_descricao',
        label: 'Motivo da indisponibilidade',
        type: 'longtext',
      },
    ],
  },
  {
    id: 'vagas',
    label: 'Vagas e escaninhos',
    fields: [
      { key: 'garagens', label: 'Garagens', type: 'text', hint: 'Ex.: 52/52A' },
      { key: 'escaninhos', label: 'Escaninhos', type: 'text', hint: 'Ex.: 50' },
    ],
  },
];

/**
 * A ficha da participação societária (pacote real-estate-equity): o empreendimento de private
 * equity imobiliário, a holding e a SPE. Só o cadastral: quem detém quanto é o quadro societário
 * (`ownership.ts`), e VGV, custo, fluxo, obra e valor são do motor de projeção e da carteira,
 * nunca campo digitado.
 */
const PARTICIPATION_GROUPS: ProfileGroup[] = [
  {
    id: 'identificacao',
    label: 'Identificação',
    fields: [
      {
        key: 'natureza',
        label: 'Natureza',
        type: 'enum',
        options: opts([
          ['empreendimento', 'Empreendimento'],
          ['holding', 'Holding'],
          ['spe', 'SPE'],
          ['incorporadora', 'Incorporadora'],
          ['outra', 'Outra'],
        ]),
      },
      {
        key: 'spe_nome',
        label: 'SPE do empreendimento',
        type: 'text',
        hint: 'Ex.: RP013 Cons. Inc. Ltda',
      },
      { key: 'spe_cnpj', label: 'CNPJ da SPE', type: 'cnpj' },
    ],
  },
  {
    id: 'localizacao',
    label: 'Localização',
    fields: [
      { key: 'cidade', label: 'Cidade', type: 'text' },
      { key: 'uf', label: 'UF', type: 'enum', options: UFS },
    ],
  },
  {
    id: 'participacao_informada',
    label: 'Participação informada pela fonte',
    fields: [
      {
        key: 'participacao_efetiva_informada',
        label: 'Participação efetiva da HDI (%)',
        type: 'percent',
        max: 100,
        hint: 'Look-through que a planilha traz, não calculado; o quadro societário traz os percentuais diretos',
      },
    ],
  },
];

/** Um campo da base de crédito, para as fichas próprias que repetem a remuneração e o rating. */
const baseField = (key: string): ProfileField => {
  const found = BASE.flatMap((group) => group.fields).find((field) => field.key === key);
  if (!found) throw new Error(`Campo da base de crédito inexistente: ${key}`);
  return found;
};

/** O rating da base de crédito inteiro (agência, nota e data). */
const ratingFields = (): ProfileField[] => [
  baseField('rating_agencia'),
  baseField('rating_nota'),
  baseField('rating_data'),
];

const FUND_DAY_COUNT = opts([
  ['uteis', 'Dias úteis'],
  ['corridos', 'Dias corridos'],
]);

const CURRENCIES = opts([
  ['BRL', 'Real (BRL)'],
  ['USD', 'Dólar (USD)'],
  ['EUR', 'Euro (EUR)'],
  ['outra', 'Outra'],
]);

/**
 * As fichas das categorias que ainda não tinham campo próprio (pedido do usuário de 3/12/2026:
 * o Resumo traz o essencial de cada tipo de ativo). Só o que cadastra e identifica o papel:
 * preço, posição, valor e rentabilidade vêm da carteira e dos motores, nunca de campo digitado.
 * O emissor, o CNPJ e os identificadores continuam no cadastro do instrumento.
 */
const BANK_SECURITY_GROUPS: ProfileGroup[] = [
  {
    id: 'titulo',
    label: 'Título',
    fields: [
      {
        key: 'tipo_titulo',
        label: 'Tipo do título',
        type: 'enum',
        options: opts([
          ['cdb', 'CDB'],
          ['rdb', 'RDB'],
          ['lci', 'LCI'],
          ['lca', 'LCA'],
          ['lc', 'LC'],
          ['lf', 'Letra financeira'],
          ['outro', 'Outro'],
        ]),
      },
      baseField('data_emissao'),
      baseField('data_vencimento'),
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração',
    fields: [
      baseField('indexador'),
      baseField('taxa'),
      baseField('percentual_indice'),
      baseField('base_dias'),
      baseField('periodicidade_juros'),
    ],
  },
  {
    id: 'liquidez',
    label: 'Liquidez e proteção',
    fields: [
      { key: 'liquidez_diaria', label: 'Liquidez diária', type: 'boolean' },
      { key: 'carencia_ate', label: 'Carência até', type: 'date' },
      { key: 'cobertura_fgc', label: 'Coberto pelo FGC', type: 'boolean' },
    ],
  },
  { id: 'rating', label: 'Rating', fields: ratingFields() },
];

const GOVERNMENT_BOND_GROUPS: ProfileGroup[] = [
  {
    id: 'titulo',
    label: 'Título',
    fields: [
      {
        key: 'tipo_titulo',
        label: 'Tipo do título',
        type: 'enum',
        options: opts([
          ['lft', 'LFT (Tesouro Selic)'],
          ['ltn', 'LTN (Tesouro Prefixado)'],
          ['ntn_f', 'NTN-F (Prefixado com juros)'],
          ['ntn_b', 'NTN-B (Tesouro IPCA+ com juros)'],
          ['ntn_b_principal', 'NTN-B Principal (Tesouro IPCA+)'],
          ['ntn_c', 'NTN-C'],
        ]),
      },
      { key: 'data_emissao', label: 'Data de emissão', type: 'date' },
      { key: 'data_vencimento', label: 'Data de vencimento', type: 'date' },
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração',
    fields: [
      {
        key: 'indexador',
        label: 'Indexador',
        type: 'enum',
        options: opts([
          ['selic', 'Selic'],
          ['ipca', 'IPCA'],
          ['igpm', 'IGP-M'],
          ['pre', 'Prefixado'],
        ]),
      },
      {
        key: 'cupom',
        label: 'Cupom (% a.a.)',
        type: 'percent',
        max: 100,
        hint: 'Ex.: 10 na NTN-F. A taxa de compra do papel não é cadastro: vem da carteira.',
      },
      {
        key: 'periodicidade_cupom',
        label: 'Pagamento do cupom',
        type: 'enum',
        options: opts([
          ['semestral', 'Semestral'],
          ['no_vencimento', 'No vencimento'],
        ]),
      },
    ],
  },
];

const FUND_CONDOMINIUM = opts([
  ['aberto', 'Aberto'],
  ['fechado', 'Fechado'],
]);

const FUND_PROVIDERS: ProfileField[] = [
  { key: 'gestor', label: 'Gestor', type: 'text' },
  { key: 'administrador', label: 'Administrador', type: 'text' },
];

/**
 * O giro diário médio: o que a Liquidez lê para vender a posição aos poucos (cota negociada em
 * bolsa e ação). Preenche-se uma vez no instrumento e vale para todos os fundos que o detêm.
 */
const DAILY_VOLUME_GROUP: ProfileGroup = {
  id: 'liquidez',
  label: 'Liquidez',
  fields: [
    {
      key: 'giro_diario_medio',
      label: 'Giro diário médio (R$)',
      type: 'money',
      hint: 'Volume médio negociado por dia, em reais. A Liquidez conta só uma parte dele ao vender.',
    },
  ],
};

const REAL_ESTATE_FUND_QUOTA_GROUPS: ProfileGroup[] = [
  {
    id: 'fundo',
    label: 'Fundo',
    fields: [
      { key: 'cnpj_fundo', label: 'CNPJ do fundo', type: 'cnpj' },
      {
        key: 'segmento',
        label: 'Segmento',
        type: 'enum',
        options: opts([
          ['tijolo_renda', 'Tijolo (renda)'],
          ['tijolo_desenvolvimento', 'Tijolo (desenvolvimento)'],
          ['papel', 'Papel (recebíveis)'],
          ['hibrido', 'Híbrido'],
          ['fundo_de_fundos', 'Fundo de fundos'],
          ['outro', 'Outro'],
        ]),
      },
      {
        key: 'tipo_gestao',
        label: 'Gestão',
        type: 'enum',
        options: opts([
          ['ativa', 'Ativa'],
          ['passiva', 'Passiva'],
        ]),
      },
      {
        key: 'prazo',
        label: 'Prazo',
        type: 'enum',
        options: opts([
          ['indeterminado', 'Indeterminado'],
          ['determinado', 'Determinado'],
        ]),
      },
      { key: 'data_inicio', label: 'Início do fundo', type: 'date' },
    ],
  },
  { id: 'prestadores', label: 'Prestadores', fields: FUND_PROVIDERS },
  DAILY_VOLUME_GROUP,
];

const CREDIT_FUND_QUOTA_GROUPS: ProfileGroup[] = [
  {
    id: 'fundo',
    label: 'Fundo',
    fields: [
      { key: 'cnpj_fundo', label: 'CNPJ do fundo', type: 'cnpj' },
      {
        key: 'classe',
        label: 'Subclasse da cota',
        type: 'enum',
        options: opts([
          ['unica', 'Única'],
          ['senior', 'Sênior'],
          ['mezanino', 'Mezanino'],
          ['subordinada', 'Subordinada'],
        ]),
      },
      { key: 'condominio', label: 'Condomínio', type: 'enum', options: FUND_CONDOMINIUM },
      {
        key: 'segmento_lastro',
        label: 'Segmento do lastro',
        type: 'enum',
        options: opts([
          ['corporativo', 'Crédito corporativo'],
          ['imobiliario', 'Imobiliário'],
          ['agro', 'Agronegócio'],
          ['consignado', 'Consignado'],
          ['cartoes', 'Cartões e varejo'],
          ['financeiro', 'Instituições financeiras'],
          ['outro', 'Outro'],
        ]),
      },
      { key: 'data_inicio', label: 'Início do fundo', type: 'date' },
      baseField('data_vencimento'),
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração e amortização',
    fields: [
      baseField('indexador'),
      baseField('taxa'),
      baseField('percentual_indice'),
      baseField('base_dias'),
      baseField('amortizacao'),
    ],
  },
  {
    id: 'prestadores',
    label: 'Prestadores',
    fields: [...FUND_PROVIDERS, { key: 'custodiante', label: 'Custodiante', type: 'text' }],
  },
  { id: 'rating', label: 'Rating', fields: ratingFields() },
  DAILY_VOLUME_GROUP,
];

const FUND_QUOTA_GROUPS: ProfileGroup[] = [
  {
    id: 'fundo',
    label: 'Fundo',
    fields: [
      { key: 'cnpj_fundo', label: 'CNPJ do fundo', type: 'cnpj' },
      {
        key: 'classificacao',
        label: 'Classificação',
        type: 'enum',
        options: opts([
          ['renda_fixa', 'Renda fixa'],
          ['multimercado', 'Multimercado'],
          ['acoes', 'Ações'],
          ['cambial', 'Cambial'],
          ['fip', 'Participações (FIP)'],
          ['outro', 'Outra'],
        ]),
      },
      {
        key: 'estrategia',
        label: 'Estratégia ou subclasse',
        type: 'text',
        hint: 'Só para descrever. Ex.: Macro, Duração baixa.',
      },
      { key: 'condominio', label: 'Condomínio', type: 'enum', options: FUND_CONDOMINIUM },
      {
        key: 'publico_alvo',
        label: 'Público-alvo',
        type: 'enum',
        options: opts([
          ['geral', 'Geral'],
          ['qualificado', 'Investidor qualificado'],
          ['profissional', 'Investidor profissional'],
        ]),
      },
      { key: 'data_inicio', label: 'Início do fundo', type: 'date' },
    ],
  },
  { id: 'prestadores', label: 'Prestadores', fields: FUND_PROVIDERS },
  {
    id: 'prazos',
    label: 'Prazos',
    fields: [
      {
        key: 'cotizacao_aplicacao_dias',
        label: 'Cotização da aplicação (D+)',
        type: 'integer',
        max: 365,
        hint: 'Dias depois do pedido. D+0 é 0.',
      },
      {
        key: 'cotizacao_resgate_dias',
        label: 'Cotização do resgate (D+)',
        type: 'integer',
        max: 365,
        hint: 'Dias depois do pedido. Ex.: 30 para D+30.',
      },
      {
        key: 'liquidacao_resgate_dias',
        label: 'Liquidação do resgate (D+)',
        type: 'integer',
        max: 365,
        hint: 'Dias depois do pedido, não depois da cotização. Ex.: 32 para D+32.',
      },
      {
        key: 'contagem_prazos',
        label: 'Contagem dos prazos',
        type: 'enum',
        options: FUND_DAY_COUNT,
      },
    ],
  },
  {
    id: 'taxas',
    label: 'Taxas',
    fields: [
      {
        key: 'taxa_administracao',
        label: 'Taxa de administração (% a.a.)',
        type: 'percent',
        max: 100,
      },
      {
        key: 'taxa_performance',
        label: 'Taxa de performance (% do excesso)',
        type: 'percent',
        max: 100,
        hint: 'Ex.: 20 para 20% do que exceder o benchmark.',
      },
      {
        key: 'benchmark_performance',
        label: 'Benchmark da performance',
        type: 'enum',
        options: opts([
          ['cdi', 'CDI'],
          ['ipca', 'IPCA'],
          ['ibovespa', 'Ibovespa'],
          ['ima_b', 'IMA-B'],
          ['dolar', 'Dólar'],
          ['outro', 'Outro'],
        ]),
      },
    ],
  },
  DAILY_VOLUME_GROUP,
];

const STOCK_GROUPS: ProfileGroup[] = [
  {
    id: 'papel',
    label: 'Papel',
    fields: [
      {
        key: 'especie',
        label: 'Espécie',
        type: 'enum',
        options: opts([
          ['on', 'Ordinária (ON)'],
          ['pn', 'Preferencial (PN)'],
          ['pna', 'Preferencial classe A (PNA)'],
          ['pnb', 'Preferencial classe B (PNB)'],
          ['unit', 'Unit'],
          ['bdr', 'BDR'],
          ['outra', 'Outra'],
        ]),
      },
      {
        key: 'segmento_listagem',
        label: 'Segmento de listagem',
        type: 'enum',
        options: opts([
          ['novo_mercado', 'Novo Mercado'],
          ['nivel_2', 'Nível 2'],
          ['nivel_1', 'Nível 1'],
          ['bovespa_mais', 'Bovespa Mais'],
          ['tradicional', 'Tradicional'],
          ['outro', 'Outro'],
        ]),
      },
      {
        key: 'bolsa',
        label: 'Bolsa',
        type: 'enum',
        options: opts([
          ['b3', 'B3'],
          ['nyse', 'NYSE'],
          ['nasdaq', 'Nasdaq'],
          ['outra', 'Outra'],
        ]),
      },
      { key: 'moeda', label: 'Moeda', type: 'enum', options: CURRENCIES },
      { key: 'lote_padrao', label: 'Lote padrão', type: 'integer', min: 1, hint: 'Ex.: 100' },
    ],
  },
  {
    id: 'companhia',
    label: 'Companhia',
    fields: [
      { key: 'setor', label: 'Setor', type: 'text', hint: 'Ex.: Financeiro, Energia elétrica' },
      { key: 'atividade', label: 'Atividade', type: 'longtext' },
    ],
  },
  DAILY_VOLUME_GROUP,
];

const OPTION_GROUPS: ProfileGroup[] = [
  {
    id: 'contrato',
    label: 'Contrato',
    fields: [
      {
        key: 'tipo_opcao',
        label: 'Tipo',
        type: 'enum',
        options: opts([
          ['call', 'Compra (call)'],
          ['put', 'Venda (put)'],
        ]),
      },
      {
        key: 'estilo',
        label: 'Estilo',
        type: 'enum',
        options: opts([
          ['americana', 'Americana'],
          ['europeia', 'Europeia'],
        ]),
      },
      { key: 'ativo_objeto', label: 'Ativo objeto', type: 'text', hint: 'Ex.: PETR4' },
      { key: 'preco_exercicio', label: 'Preço de exercício', type: 'money' },
      { key: 'data_vencimento', label: 'Data de vencimento', type: 'date' },
      { key: 'lote', label: 'Lote', type: 'integer', min: 1 },
    ],
  },
];

/** As duas pontas de um swap: indexador, % do indexador e taxa, cada um no seu campo. */
const swapLeg = (side: 'ativa' | 'passiva'): ProfileField[] => {
  const swap: AppliesWhen = { field: 'tipo_derivativo', in: ['swap'] };
  const indexer: AppliesWhen = { field: `ponta_${side}_indexador`, notIn: ['pre'] };
  return [
    {
      key: `ponta_${side}_indexador`,
      label: `Ponta ${side}: indexador`,
      type: 'enum',
      options: [...INDEXERS, ...opts([['dolar', 'Dólar']])],
      appliesWhen: [swap],
    },
    {
      key: `ponta_${side}_taxa`,
      label: `Ponta ${side}: taxa (% a.a.)`,
      type: 'percent',
      min: -100,
      hint: 'Prefixado: a taxa. Com indexador: o spread.',
      appliesWhen: [swap],
    },
    {
      key: `ponta_${side}_percentual`,
      label: `Ponta ${side}: % do indexador`,
      type: 'percent',
      min: 0.01,
      hint: 'Em branco vale 100%.',
      appliesWhen: [swap, indexer],
    },
  ];
};

const DERIVATIVE_GROUPS: ProfileGroup[] = [
  {
    id: 'contrato',
    label: 'Contrato',
    fields: [
      {
        key: 'tipo_derivativo',
        label: 'Tipo',
        type: 'enum',
        options: opts([
          ['swap', 'Swap'],
          ['termo', 'Termo'],
          ['futuro', 'Futuro'],
          ['ndf', 'NDF'],
          ['outro', 'Outro'],
        ]),
      },
      {
        key: 'fator_risco',
        label: 'Fator de risco',
        type: 'enum',
        options: opts([
          ['juros', 'Taxa de juros (DI)'],
          ['inflacao', 'Inflação'],
          ['cambio', 'Câmbio'],
          ['indice_acoes', 'Índice de ações'],
          ['commodity', 'Commodity'],
          ['outro', 'Outro'],
        ]),
      },
      {
        key: 'ativo_referencia',
        label: 'Contrato ou índice de referência',
        type: 'text',
        hint: 'Só para identificar. Ex.: DI1F29, DOLFUT, IBOV.',
      },
      { key: 'valor_nocional', label: 'Valor nocional', type: 'money' },
      { key: 'data_inicio', label: 'Data de início', type: 'date' },
      { key: 'data_vencimento', label: 'Data de vencimento', type: 'date' },
    ],
  },
  {
    id: 'negociacao',
    label: 'Negociação',
    fields: [
      {
        key: 'mercado',
        label: 'Mercado',
        type: 'enum',
        options: opts([
          ['bolsa', 'Bolsa'],
          ['balcao', 'Balcão'],
        ]),
      },
      { key: 'contraparte', label: 'Contraparte', type: 'text' },
    ],
  },
  {
    id: 'pontas',
    label: 'Pontas (swap)',
    fields: [...swapLeg('ativa'), ...swapLeg('passiva')],
  },
];

const CASH_GROUPS: ProfileGroup[] = [
  {
    id: 'conta',
    label: 'Conta',
    fields: [
      {
        key: 'tipo_caixa',
        label: 'Tipo',
        type: 'enum',
        options: opts([
          ['conta_corrente', 'Conta corrente'],
          ['conta_remunerada', 'Conta remunerada'],
          ['compromissada', 'Compromissada'],
          ['outro', 'Outro'],
        ]),
      },
      { key: 'instituicao', label: 'Instituição', type: 'text' },
      { key: 'instituicao_cnpj', label: 'CNPJ da instituição', type: 'cnpj' },
      { key: 'agencia_conta', label: 'Agência e conta', type: 'text' },
      {
        key: 'liquidez',
        label: 'Liquidez',
        type: 'enum',
        options: opts([
          ['diaria', 'Diária'],
          ['no_vencimento', 'No vencimento'],
        ]),
      },
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração',
    fields: [
      {
        ...baseField('percentual_indice'),
        label: '% do CDI',
        hint: 'Ex.: 100 para 100% do CDI.',
        appliesWhen: undefined,
      },
    ],
  },
];

/** As categorias com grupos próprios, fora da base de crédito. */
const CUSTOM_GROUPS: Record<string, ProfileGroup[]> = {
  imovel: REAL_ESTATE_GROUPS,
  participacao: PARTICIPATION_GROUPS,
  titulo_bancario: BANK_SECURITY_GROUPS,
  titulo_publico: GOVERNMENT_BOND_GROUPS,
  cota_fii: REAL_ESTATE_FUND_QUOTA_GROUPS,
  cota_fidc: CREDIT_FUND_QUOTA_GROUPS,
  cota_fundo: FUND_QUOTA_GROUPS,
  acao: STOCK_GROUPS,
  opcao: OPTION_GROUPS,
  derivativo: DERIVATIVE_GROUPS,
  caixa: CASH_GROUPS,
};

const CREDIT_ESSENTIAL = [
  'data_emissao',
  'data_vencimento',
  'indexador',
  'taxa',
  'percentual_indice',
  'periodicidade_juros',
  'amortizacao',
  'devedor',
  'rating_nota',
];
const SECURITIZATION_ESSENTIAL = ['securitizadora', 'classe', 'regime_fiduciario', 'lastro'];

/**
 * O essencial de cada categoria, o que o Resumo da ficha mostra (pedido do usuário de
 * 3/12/2026): primeiro as informações gerais do cadastro, depois estas. O resto fica na aba
 * Características.
 */
const ESSENTIAL: Record<string, string[]> = {
  cri: [...CREDIT_ESSENTIAL, ...SECURITIZATION_ESSENTIAL],
  cra: [...CREDIT_ESSENTIAL, ...SECURITIZATION_ESSENTIAL],
  debenture: [...CREDIT_ESSENTIAL, 'especie', 'incentivada'],
  ccb: [...CREDIT_ESSENTIAL, 'credor_original'],
  cci: [...CREDIT_ESSENTIAL, 'tipo_cci', 'imovel_matricula'],
  nota_comercial: CREDIT_ESSENTIAL,
  credito_outro: CREDIT_ESSENTIAL,
  titulo_bancario: [
    'tipo_titulo',
    'data_emissao',
    'data_vencimento',
    'indexador',
    'taxa',
    'percentual_indice',
    'periodicidade_juros',
    'liquidez_diaria',
    'cobertura_fgc',
    'rating_nota',
  ],
  titulo_publico: ['tipo_titulo', 'data_vencimento', 'indexador', 'cupom', 'periodicidade_cupom'],
  cota_fii: [
    'cnpj_fundo',
    'segmento',
    'tipo_gestao',
    'gestor',
    'administrador',
    'giro_diario_medio',
  ],
  cota_fidc: [
    'cnpj_fundo',
    'classe',
    'condominio',
    'segmento_lastro',
    'data_vencimento',
    'indexador',
    'taxa',
    'percentual_indice',
    'amortizacao',
    'gestor',
    'administrador',
    'rating_nota',
    'giro_diario_medio',
  ],
  cota_fundo: [
    'cnpj_fundo',
    'classificacao',
    'estrategia',
    'condominio',
    'publico_alvo',
    'gestor',
    'administrador',
    'cotizacao_resgate_dias',
    'liquidacao_resgate_dias',
    'contagem_prazos',
    'taxa_administracao',
    'taxa_performance',
    'benchmark_performance',
    'giro_diario_medio',
  ],
  acao: ['especie', 'segmento_listagem', 'bolsa', 'moeda', 'setor', 'giro_diario_medio'],
  opcao: ['tipo_opcao', 'estilo', 'ativo_objeto', 'preco_exercicio', 'data_vencimento'],
  derivativo: [
    'tipo_derivativo',
    'ativo_referencia',
    'valor_nocional',
    'data_inicio',
    'data_vencimento',
    'mercado',
    'contraparte',
  ],
  caixa: ['tipo_caixa', 'instituicao', 'instituicao_cnpj', 'liquidez', 'percentual_indice'],
  imovel: [
    'empreendimento',
    'torre',
    'unidade',
    'tipo_unidade',
    'area_total',
    'cidade',
    'uf',
    'cartorio',
    'indisponivel',
  ],
  participacao: [
    'natureza',
    'spe_nome',
    'spe_cnpj',
    'cidade',
    'uf',
    'participacao_efetiva_informada',
  ],
};

/** As categorias que já têm ficha própria: todas. */
export const PROFILE_CATEGORIES = [...Object.keys(EXTRAS), ...Object.keys(CUSTOM_GROUPS)];

export function hasProfile(category: string): boolean {
  return category in EXTRAS || category in CUSTOM_GROUPS;
}

/** Os grupos e campos da ficha de uma categoria, com o essencial marcado; vazio sem ficha. */
export function profileGroups(category: string): ProfileGroup[] {
  const essential = new Set(ESSENTIAL[category] ?? []);
  const mark = (groups: ProfileGroup[]): ProfileGroup[] =>
    groups.map((group) => ({
      ...group,
      fields: group.fields.map((field) => ({ ...field, essential: essential.has(field.key) })),
    }));
  const custom = CUSTOM_GROUPS[category];
  if (custom) return mark(custom);
  const extras = EXTRAS[category];
  if (!extras) return [];
  return mark(
    BASE.map((group) => ({
      ...group,
      fields: [...(extras[group.id] ?? []), ...group.fields],
    })),
  );
}

export type ProfileValue = string | number | boolean;

export type ProfileCheck =
  | { ok: true; values: Record<string, ProfileValue | null> }
  | { ok: false; field: string; message: string };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const PERCENT_CEILING = 1000;

/** A faixa de um número: piso zero por padrão; teto só no percentual, salvo `max`. */
export function rangeOf(field: ProfileField): { min: number; max: number | null } {
  return {
    min: field.min ?? 0,
    max: field.max ?? (field.type === 'percent' ? PERCENT_CEILING : null),
  };
}

const numberText = (n: number) => String(n).replace('.', ',');

function inRange(
  field: ProfileField,
  n: number,
): { ok: true; value: number } | { ok: false; message: string } {
  const { min, max } = rangeOf(field);
  if (n < min || (max !== null && n > max)) {
    return {
      ok: false,
      message:
        max === null
          ? `deve ser ${numberText(min)} ou mais`
          : `deve ficar entre ${numberText(min)} e ${numberText(max)}`,
    };
  }
  return { ok: true, value: n };
}

export function checkValue(
  field: ProfileField,
  raw: unknown,
): { ok: true; value: ProfileValue | null } | { ok: false; message: string } {
  if (raw === null || raw === '') return { ok: true, value: null };
  switch (field.type) {
    case 'text':
    case 'longtext': {
      if (typeof raw !== 'string') return { ok: false, message: 'deve ser texto' };
      const text = raw.trim();
      const max = field.type === 'text' ? 300 : 4000;
      if (text.length > max) return { ok: false, message: `tem no máximo ${max} caracteres` };
      return { ok: true, value: text || null };
    }
    case 'cnpj': {
      const digits = typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
      if (!isValidCnpj(digits)) return { ok: false, message: 'não é um CNPJ válido' };
      return { ok: true, value: digits };
    }
    case 'date': {
      if (typeof raw !== 'string' || !ISO_DAY.test(raw)) {
        return { ok: false, message: 'deve ser uma data (AAAA-MM-DD)' };
      }
      return { ok: true, value: raw };
    }
    case 'integer': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isInteger(n)) return { ok: false, message: 'deve ser um número inteiro' };
      return inRange(field, n);
    }
    case 'decimal':
    case 'money':
    case 'percent': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return { ok: false, message: 'deve ser um número' };
      return inRange(field, n);
    }
    case 'enum': {
      if (typeof raw !== 'string' || !field.options?.some((o) => o.id === raw)) {
        return { ok: false, message: 'tem um valor fora da lista' };
      }
      return { ok: true, value: raw };
    }
    case 'boolean':
      if (typeof raw !== 'boolean') return { ok: false, message: 'deve ser sim ou não' };
      return { ok: true, value: raw };
  }
}

/**
 * Confere uma mudança na ficha contra o catálogo da categoria (função pura). `null` ou texto
 * vazio limpa o campo; campo fora do catálogo é recusado, nunca gravado em silêncio.
 */
export function checkProfilePatch(category: string, patch: Record<string, unknown>): ProfileCheck {
  const fields = new Map(profileGroups(category).flatMap((g) => g.fields.map((f) => [f.key, f])));
  const values: Record<string, ProfileValue | null> = {};
  for (const [key, raw] of Object.entries(patch)) {
    const field = fields.get(key);
    if (!field) return { ok: false, field: key, message: 'não existe na ficha deste tipo' };
    const checked = checkValue(field, raw);
    if (!checked.ok) return { ok: false, field: field.label, message: checked.message };
    values[key] = checked.value;
  }
  return { ok: true, values };
}

/** O campo se aplica, dados os outros valores da ficha? Sem condição, sempre. */
export function appliesTo(field: ProfileField, fields: Record<string, ProfileValue>): boolean {
  return (field.appliesWhen ?? []).every((rule) => {
    const current = fields[rule.field];
    const value = current === undefined ? undefined : String(current);
    if (rule.in) return value !== undefined && rule.in.includes(value);
    if (rule.notIn) return value === undefined || !rule.notIn.includes(value);
    return true;
  });
}

/** Pares de datas que têm ordem: a primeira não pode vir depois da segunda. */
const DATE_ORDER: [string, string][] = [
  ['data_emissao', 'data_vencimento'],
  ['data_inicio', 'data_vencimento'],
];

export type ProfileConsistency = { ok: true } | { ok: false; field: string; message: string };

/**
 * Confere a ficha inteira (a que vale depois da mudança), porque algumas regras ligam um campo ao
 * outro: o `% do indexador` não existe num papel prefixado, a ponta do swap só existe num swap, a
 * emissão não vem depois do vencimento. Função pura.
 */
export function checkProfileConsistency(
  category: string,
  fields: Record<string, ProfileValue>,
): ProfileConsistency {
  const catalog = new Map(profileGroups(category).flatMap((g) => g.fields.map((f) => [f.key, f])));
  for (const field of catalog.values()) {
    if (fields[field.key] === undefined || appliesTo(field, fields)) continue;
    const rule = (field.appliesWhen ?? []).find(
      (r) => !appliesTo({ ...field, appliesWhen: [r] }, fields),
    );
    const other = rule ? catalog.get(rule.field) : undefined;
    const label = (id: string) => other?.options?.find((o) => o.id === id)?.label ?? id;
    const message = !rule
      ? 'não se aplica a este papel'
      : rule.in
        ? `só se aplica quando ${other?.label ?? rule.field} é ${rule.in.map(label).join(' ou ')}`
        : `não se aplica quando ${other?.label ?? rule.field} é ${(rule.notIn ?? []).map(label).join(' ou ')}`;
    return { ok: false, field: field.label, message };
  }
  for (const [first, second] of DATE_ORDER) {
    const a = fields[first];
    const b = fields[second];
    if (typeof a === 'string' && typeof b === 'string' && a > b) {
      return {
        ok: false,
        field: catalog.get(first)?.label ?? first,
        message: `não pode ser depois de ${catalog.get(second)?.label ?? second}`,
      };
    }
  }
  return { ok: true };
}

/**
 * Aplica a mudança sobre a ficha que valia: só o campo alterado muda de fonte (regra de dado
 * 3); `null` remove o campo. Devolve os campos que de fato mudaram.
 */
export function applyProfilePatch<S>(
  current: Record<string, ProfileValue>,
  sources: Record<string, S>,
  values: Record<string, ProfileValue | null>,
  source: S,
): { fields: Record<string, ProfileValue>; fieldSources: Record<string, S>; changed: string[] } {
  const fields = { ...current };
  const fieldSources = { ...sources };
  const changed: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (value === null) {
      if (key in fields) {
        delete fields[key];
        fieldSources[key] = source;
        changed.push(key);
      }
    } else if (fields[key] !== value) {
      fields[key] = value;
      fieldSources[key] = source;
      changed.push(key);
    }
  }
  return { fields, fieldSources, changed };
}
