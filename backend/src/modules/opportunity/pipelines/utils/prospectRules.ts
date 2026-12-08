/**
 * Novos Ativos (pedido do usuário de 17/11/2026, refeito em 8/12/2026): a análise de um ativo
 * antes da esteira de Trading. Puras. O sistema anterior não tinha nada antes da esteira (o ativo
 * nascia na solicitação; pacote oportunidades, "Prospecção de Ativos"); o desenho é novo.
 *
 * - Um fluxo único para toda classe de ativo: Originação, Análise do Ativo e Viabilidade, Due
 *   Diligence, Análise Final e Conclusão; termina em **aprovado** (sucesso) ou **reprovado**
 *   (perda, com motivo). O comitê formal fica na esteira de Trading, para não haver dois.
 * - Não há checklist: o que a etapa exige é o **parecer** de quem analisou. Os pareceres da
 *   Análise do Ativo e Viabilidade, da Due Diligence e da Análise Final são obrigatórios para
 *   seguir; aprovar pede também os dados que a esteira de Trading precisa e a recomendação.
 * - A classe de ativo define a ficha: os rótulos, os campos próprios (guardados em `details`) e
 *   o que é obrigatório para aprovar.
 */

export const PROSPECT_STAGES = [
  { id: 'originacao', label: 'Originação' },
  { id: 'analise', label: 'Análise do Ativo e Viabilidade' },
  { id: 'due_diligence', label: 'Due Diligence' },
  { id: 'analise_final', label: 'Análise Final' },
  { id: 'conclusao', label: 'Conclusão' },
] as const;
export type ProspectStage = (typeof PROSPECT_STAGES)[number]['id'];

export const WON_STAGE = 'aprovado';
export const LOST_STAGE = 'reprovado';

/** Todas as etapas, as finais no fim. */
export const ALL_STAGES: { id: string; label: string }[] = [
  ...PROSPECT_STAGES,
  { id: WON_STAGE, label: 'Aprovado' },
  { id: LOST_STAGE, label: 'Reprovado' },
];

/** As etapas que só se deixam com o parecer de quem analisou. */
export const OPINION_STAGES = ['analise', 'due_diligence', 'analise_final'] as const;

export const OPINION_VERDICTS = [
  { id: 'favoravel', label: 'Favorável' },
  { id: 'favoravel_com_ressalvas', label: 'Favorável com ressalvas' },
  { id: 'desfavoravel', label: 'Desfavorável' },
] as const;

export const isProspectClosed = (stage: string) => stage === WON_STAGE || stage === LOST_STAGE;

export const prospectStageLabel = (stage: string) =>
  ALL_STAGES.find((s) => s.id === stage)?.label ?? stage;

/** A posição da etapa no fluxo: as finais vêm depois de todas as abertas. */
const stageIndex = (stage: string) => ALL_STAGES.findIndex((s) => s.id === stage);

// --------------------------------------------------------------------------------------------
// Classes de ativo e a ficha de cada uma
// --------------------------------------------------------------------------------------------

export const ASSET_CLASSES = [
  'renda_fixa',
  'credito_privado',
  'acoes',
  'ativos_reais',
  'private_equity',
  'multiestrategia',
  'caixa',
  'derivativos',
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type FieldType =
  'text' | 'longtext' | 'date' | 'integer' | 'decimal' | 'percent' | 'money' | 'enum' | 'boolean';

export interface FieldSpec {
  key: string;
  label: string;
  type: FieldType;
  options?: { id: string; label: string }[];
}

/** Os campos gerais que só algumas classes têm: indexador, taxa e vencimento. */
export type BaseField = 'indexador' | 'taxa' | 'vencimento';

export interface ClassSpec {
  label: string;
  /** As categorias do Cadastro que a classe cobre. */
  categories: { id: string; label: string }[];
  /** Quem é a contraparte: o emissor, a companhia, o gestor… */
  counterparty: string;
  /** O que é o código: o do papel, o ticker, o CNPJ do fundo… */
  code: string;
  /** A mesa que acompanha o ativo (slug de mesa do Cadastro). */
  desk: string;
  /** Dos campos gerais, os que a classe usa além da contraparte, do código e do valor. */
  base: BaseField[];
  /** Os dados que a aprovação exige, além da contraparte e do valor. */
  required: (BaseField | 'codigo')[];
  /** Os campos próprios da classe. */
  fields: FieldSpec[];
}

const opts = (pairs: [string, string][]) => pairs.map(([id, label]) => ({ id, label }));

const PERIODS = opts([
  ['mensal', 'Mensal'],
  ['trimestral', 'Trimestral'],
  ['semestral', 'Semestral'],
  ['anual', 'Anual'],
  ['no_vencimento', 'No vencimento'],
]);

const AMORTIZATION = opts([
  ['bullet', 'No vencimento (bullet)'],
  ['mensal', 'Mensal'],
  ['trimestral', 'Trimestral'],
  ['semestral', 'Semestral'],
  ['anual', 'Anual'],
  ['price', 'Tabela Price'],
  ['sac', 'SAC'],
  ['outra', 'Outra'],
]);

export const CLASS_SPECS: Record<AssetClass, ClassSpec> = {
  renda_fixa: {
    label: 'Renda fixa',
    categories: [
      { id: 'titulo_publico', label: 'Título público' },
      { id: 'titulo_bancario', label: 'Título bancário (CDB, LCI, LCA, LF)' },
    ],
    counterparty: 'Emissor',
    code: 'Código ou ISIN do título',
    desk: 'renda-fixa',
    base: ['indexador', 'taxa', 'vencimento'],
    required: ['indexador', 'taxa', 'vencimento'],
    fields: [
      { key: 'data_emissao', label: 'Data de emissão', type: 'date' },
      { key: 'periodicidade_juros', label: 'Pagamento de juros', type: 'enum', options: PERIODS },
      { key: 'liquidez_diaria', label: 'Liquidez diária', type: 'boolean' },
      { key: 'cobertura_fgc', label: 'Coberto pelo FGC', type: 'boolean' },
      { key: 'rating', label: 'Rating', type: 'text' },
    ],
  },
  credito_privado: {
    label: 'Crédito privado',
    categories: [
      { id: 'cri', label: 'CRI' },
      { id: 'cra', label: 'CRA' },
      { id: 'debenture', label: 'Debênture' },
      { id: 'ccb', label: 'CCB' },
      { id: 'cci', label: 'CCI' },
      { id: 'nota_comercial', label: 'Nota comercial' },
      { id: 'cota_fidc', label: 'Cota de FIDC' },
      { id: 'credito_outro', label: 'Outro crédito' },
    ],
    counterparty: 'Emissor ou devedor',
    code: 'Código do papel (CETIP ou ISIN)',
    desk: 'credito',
    base: ['indexador', 'taxa', 'vencimento'],
    required: ['indexador', 'taxa', 'vencimento'],
    fields: [
      { key: 'securitizadora', label: 'Securitizadora', type: 'text' },
      { key: 'lastro', label: 'Lastro', type: 'text' },
      { key: 'garantias', label: 'Garantias', type: 'longtext' },
      { key: 'amortizacao', label: 'Amortização', type: 'enum', options: AMORTIZATION },
      { key: 'periodicidade_juros', label: 'Pagamento de juros', type: 'enum', options: PERIODS },
      { key: 'agente_fiduciario', label: 'Agente fiduciário', type: 'text' },
      {
        key: 'regime_oferta',
        label: 'Regime de oferta',
        type: 'enum',
        options: opts([
          ['cvm_160', 'CVM 160'],
          ['cvm_476', 'CVM 476'],
          ['privada', 'Colocação privada'],
        ]),
      },
      { key: 'rating', label: 'Rating', type: 'text' },
    ],
  },
  acoes: {
    label: 'Ações',
    categories: [{ id: 'acao', label: 'Ação' }],
    counterparty: 'Companhia',
    code: 'Ticker',
    desk: 'renda-variavel',
    base: [],
    required: [],
    fields: [
      {
        key: 'especie',
        label: 'Espécie',
        type: 'enum',
        options: opts([
          ['on', 'Ordinária (ON)'],
          ['pn', 'Preferencial (PN)'],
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
          ['tradicional', 'Tradicional'],
          ['outro', 'Outro'],
        ]),
      },
      { key: 'setor', label: 'Setor', type: 'text' },
      { key: 'preco_alvo', label: 'Preço-alvo', type: 'money' },
      { key: 'volume_medio_diario', label: 'Volume médio diário', type: 'money' },
    ],
  },
  ativos_reais: {
    label: 'Ativos reais',
    categories: [
      { id: 'cota_fii', label: 'Cota de FII' },
      { id: 'imovel', label: 'Imóvel' },
    ],
    counterparty: 'Gestor ou proprietário',
    code: 'CNPJ do fundo ou matrícula',
    desk: 'real-estate',
    base: [],
    required: [],
    fields: [
      {
        key: 'segmento',
        label: 'Segmento',
        type: 'enum',
        options: opts([
          ['tijolo_renda', 'Tijolo (renda)'],
          ['tijolo_desenvolvimento', 'Tijolo (desenvolvimento)'],
          ['papel', 'Papel (recebíveis)'],
          ['hibrido', 'Híbrido'],
          ['outro', 'Outro'],
        ]),
      },
      { key: 'cidade', label: 'Cidade', type: 'text' },
      { key: 'uf', label: 'UF', type: 'text' },
      { key: 'area_m2', label: 'Área (m²)', type: 'decimal' },
      { key: 'taxa_capitalizacao', label: 'Taxa de capitalização (% a.a.)', type: 'percent' },
      { key: 'vacancia', label: 'Vacância (%)', type: 'percent' },
    ],
  },
  private_equity: {
    label: 'Private equity',
    categories: [{ id: 'participacao', label: 'Participação societária' }],
    counterparty: 'Empresa ou empreendimento',
    code: 'CNPJ da empresa',
    desk: 'real-estate',
    base: [],
    required: [],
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
      { key: 'participacao_pct', label: 'Participação pretendida (%)', type: 'percent' },
      { key: 'valuation', label: 'Valor da empresa (valuation)', type: 'money' },
      { key: 'setor', label: 'Setor', type: 'text' },
      { key: 'tir_alvo', label: 'TIR-alvo (% a.a.)', type: 'percent' },
      { key: 'prazo_saida_anos', label: 'Prazo até a saída (anos)', type: 'integer' },
      { key: 'governanca', label: 'Direitos e governança', type: 'longtext' },
    ],
  },
  multiestrategia: {
    label: 'Multiestratégia',
    categories: [{ id: 'cota_fundo', label: 'Cota de fundo' }],
    counterparty: 'Gestor',
    code: 'CNPJ do fundo',
    desk: 'renda-variavel',
    base: [],
    required: ['codigo'],
    fields: [
      {
        key: 'classificacao',
        label: 'Classificação',
        type: 'enum',
        options: opts([
          ['multimercado', 'Multimercado'],
          ['renda_fixa', 'Renda fixa'],
          ['acoes', 'Ações'],
          ['cambial', 'Cambial'],
          ['fip', 'Participações (FIP)'],
          ['fundo_de_fundos', 'Fundo de fundos'],
          ['outro', 'Outra'],
        ]),
      },
      { key: 'administrador', label: 'Administrador', type: 'text' },
      { key: 'taxa_administracao', label: 'Taxa de administração (% a.a.)', type: 'percent' },
      { key: 'taxa_performance', label: 'Taxa de performance (% do excesso)', type: 'percent' },
      { key: 'cotizacao_resgate_dias', label: 'Cotização do resgate (D+)', type: 'integer' },
      { key: 'liquidacao_resgate_dias', label: 'Liquidação do resgate (D+)', type: 'integer' },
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
    ],
  },
  caixa: {
    label: 'Caixa e liquidez',
    categories: [
      { id: 'caixa', label: 'Caixa' },
      { id: 'cota_fundo', label: 'Fundo de liquidez' },
    ],
    counterparty: 'Instituição ou gestor',
    code: 'Conta ou CNPJ do fundo',
    desk: 'renda-fixa',
    base: [],
    required: [],
    fields: [
      { key: 'instituicao_cnpj', label: 'CNPJ da instituição', type: 'text' },
      {
        key: 'liquidez',
        label: 'Liquidez',
        type: 'enum',
        options: opts([
          ['diaria', 'Diária'],
          ['no_vencimento', 'No vencimento'],
        ]),
      },
      { key: 'percentual_cdi', label: 'Remuneração (% do CDI)', type: 'percent' },
      { key: 'cobertura_fgc', label: 'Coberto pelo FGC', type: 'boolean' },
    ],
  },
  derivativos: {
    label: 'Derivativos',
    categories: [
      { id: 'opcao', label: 'Opção' },
      { id: 'derivativo', label: 'Swap, termo, futuro ou NDF' },
    ],
    counterparty: 'Contraparte',
    code: 'Contrato ou código de referência',
    desk: 'derivativos',
    base: ['vencimento'],
    required: ['vencimento'],
    fields: [
      {
        key: 'tipo',
        label: 'Tipo',
        type: 'enum',
        options: opts([
          ['call', 'Compra (call)'],
          ['put', 'Venda (put)'],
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
      { key: 'ativo_referencia', label: 'Ativo de referência', type: 'text' },
      { key: 'valor_nocional', label: 'Valor nocional', type: 'money' },
      { key: 'preco_exercicio', label: 'Preço de exercício', type: 'money' },
      {
        key: 'mercado',
        label: 'Mercado',
        type: 'enum',
        options: opts([
          ['bolsa', 'Bolsa'],
          ['balcao', 'Balcão'],
        ]),
      },
    ],
  },
};

export const isAssetClass = (value: string): value is AssetClass =>
  (ASSET_CLASSES as readonly string[]).includes(value);

/** Da classe guardada à classe conhecida; a que não existe mais cai em crédito privado. */
export const classSpecOf = (assetClass: string): ClassSpec =>
  isAssetClass(assetClass) ? CLASS_SPECS[assetClass] : CLASS_SPECS.credito_privado;

export const classLabel = (assetClass: string) => classSpecOf(assetClass).label;

export const categoryLabel = (assetClass: string, category: string) =>
  classSpecOf(assetClass).categories.find((c) => c.id === category)?.label ?? category;

export type DetailValue = string | number | boolean;
export type DetailsCheck =
  | { ok: true; details: Record<string, DetailValue> }
  | { ok: false; field: string; message: string };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Confere um valor contra o campo; `null` limpa. */
function checkField(
  field: FieldSpec,
  raw: unknown,
): { ok: true; value: DetailValue | null } | { ok: false; message: string } {
  if (raw === null || raw === '') return { ok: true, value: null };
  switch (field.type) {
    case 'text':
    case 'longtext': {
      if (typeof raw !== 'string') return { ok: false, message: 'deve ser texto' };
      const max = field.type === 'text' ? 300 : 4000;
      const text = raw.trim();
      if (text.length > max) return { ok: false, message: `tem no máximo ${max} caracteres` };
      return { ok: true, value: text || null };
    }
    case 'date':
      return typeof raw === 'string' && ISO_DAY.test(raw)
        ? { ok: true, value: raw }
        : { ok: false, message: 'deve ser uma data (AAAA-MM-DD)' };
    case 'integer': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isInteger(n) || n < 0) {
        return { ok: false, message: 'deve ser um número inteiro, zero ou mais' };
      }
      return { ok: true, value: n };
    }
    case 'decimal':
    case 'money':
    case 'percent': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n) || n < 0)
        return { ok: false, message: 'deve ser um número, zero ou mais' };
      if (field.type === 'percent' && n > 1000) return { ok: false, message: 'deve ser até 1000' };
      return { ok: true, value: n };
    }
    case 'enum':
      return typeof raw === 'string' && field.options?.some((o) => o.id === raw)
        ? { ok: true, value: raw }
        : { ok: false, message: 'tem um valor fora da lista' };
    case 'boolean':
      return typeof raw === 'boolean'
        ? { ok: true, value: raw }
        : { ok: false, message: 'deve ser sim ou não' };
  }
}

/**
 * Aplica a mudança da ficha sobre a que valia, conferindo contra o catálogo da classe: campo fora
 * dela é recusado (nunca gravado em silêncio) e `null` ou vazio limpa o campo.
 */
export function applyDetails(
  assetClass: string,
  current: Record<string, DetailValue>,
  patch: Record<string, unknown>,
): DetailsCheck {
  const fields = new Map(classSpecOf(assetClass).fields.map((f) => [f.key, f]));
  const details = { ...current };
  for (const [key, raw] of Object.entries(patch)) {
    const field = fields.get(key);
    if (!field) return { ok: false, field: key, message: 'não existe na ficha desta classe' };
    const checked = checkField(field, raw);
    if (!checked.ok) return { ok: false, field: field.label, message: checked.message };
    if (checked.value === null) delete details[key];
    else details[key] = checked.value;
  }
  return { ok: true, details };
}

/** A ficha guardada, descartando o que não é valor simples (o JSON do banco é aberto). */
export function readDetails(raw: unknown): Record<string, DetailValue> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, DetailValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

// --------------------------------------------------------------------------------------------
// Critérios e movimentos
// --------------------------------------------------------------------------------------------

/** O que se sabe do ativo para os critérios de etapa. */
export interface ProspectFacts {
  /** As etapas que já têm parecer. */
  opinionStages: string[];
  counterpartyName: string | null;
  amount: number | null;
  code: string | null;
  indexer: string | null;
  rate: number | null;
  maturityDate: string | null;
  /** A recomendação digitada ao aprovar. */
  recommendation: string | null;
}

export interface ProspectCriterion {
  id: string;
  label: string;
  met: boolean;
}

/**
 * Os critérios para entrar numa etapa: o parecer de cada etapa de parecer anterior; para aprovar,
 * também os dados que a esteira de Trading pede (a contraparte e o valor em toda classe, mais o
 * que a classe exige) e a recomendação. A reprovação só pede o motivo (em `planProspectMove`).
 */
export function prospectCriteria(
  assetClass: string,
  stage: string,
  facts: ProspectFacts,
): ProspectCriterion[] {
  if (stage === LOST_STAGE) return [];
  const index = stageIndex(stage);
  if (index <= 0) return [];
  const criteria: ProspectCriterion[] = OPINION_STAGES.filter((s) => stageIndex(s) < index).map(
    (s) => ({
      id: `parecer:${s}`,
      label: `Parecer de ${prospectStageLabel(s).toLowerCase()}`,
      met: facts.opinionStages.includes(s),
    }),
  );
  if (stage !== WON_STAGE) return criteria;
  const spec = classSpecOf(assetClass);
  const filled = (value: unknown) => value !== null && value !== undefined && value !== '';
  const data: [string, string, unknown][] = [
    ['contraparte', spec.counterparty, facts.counterpartyName],
    ['valor', 'Valor proposto', facts.amount],
    ...spec.required.map((key): [string, string, unknown] =>
      key === 'codigo'
        ? ['codigo', spec.code, facts.code]
        : key === 'indexador'
          ? ['indexador', 'Indexador', facts.indexer]
          : key === 'taxa'
            ? ['taxa', 'Taxa', facts.rate]
            : ['vencimento', 'Vencimento', facts.maturityDate],
    ),
  ];
  return [
    ...criteria,
    ...data.map(([id, label, value]) => ({ id, label, met: filled(value) })),
    {
      id: 'recomendacao',
      label: 'Recomendação escrita',
      met: (facts.recommendation?.trim().length ?? 0) >= 3,
    },
  ];
}

export type ProspectMove =
  | { ok: true; closedAt: Date | null; lostReason: string | null; recommendation: string | null }
  | { ok: false; code: string; message: string };

/**
 * Mover o ativo: só para uma etapa do fluxo; a reprovação pede o motivo; os critérios da etapa
 * bloqueiam; as finais fecham; voltar a uma etapa aberta reabre e limpa o motivo.
 */
export function planProspectMove(
  assetClass: string,
  from: string,
  to: string,
  input: { reason?: string | null; recommendation?: string | null },
  facts: ProspectFacts,
  now: Date,
): ProspectMove {
  if (stageIndex(to) < 0) {
    return { ok: false, code: 'ETAPA_INVALIDA', message: 'Esta etapa não existe no fluxo.' };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_ETAPA', message: 'O ativo já está nesta etapa.' };
  }
  const reason = input.reason?.trim() ?? '';
  if (to === LOST_STAGE && reason.length < 3) {
    return {
      ok: false,
      code: 'MOTIVO_OBRIGATORIO',
      message: 'Diga por que o ativo foi reprovado.',
    };
  }
  const recommendation = to === WON_STAGE ? (input.recommendation?.trim() ?? '') : null;
  const missing = prospectCriteria(assetClass, to, { ...facts, recommendation }).filter(
    (c) => !c.met,
  );
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'CRITERIO_PENDENTE',
      message: `Para mover, falta: ${missing.map((c) => c.label.toLowerCase()).join('; ')}.`,
    };
  }
  return {
    ok: true,
    closedAt: isProspectClosed(to) ? now : null,
    lostReason: to === LOST_STAGE ? reason : null,
    recommendation: to === WON_STAGE ? recommendation : null,
  };
}

export type OpinionPlan = { ok: true; text: string } | { ok: false; code: string; message: string };

/**
 * Registrar o parecer de uma etapa: só das etapas de parecer, já alcançadas, num ativo ainda
 * aberto, e com texto de verdade (corrigir é registrar de novo; o anterior fica no histórico).
 */
export function planOpinion(current: string, stage: string, text: string): OpinionPlan {
  if (isProspectClosed(current)) {
    return {
      ok: false,
      code: 'ATIVO_ENCERRADO',
      message: 'O ativo está encerrado; reabra-o para registrar parecer.',
    };
  }
  if (!(OPINION_STAGES as readonly string[]).includes(stage)) {
    return { ok: false, code: 'ETAPA_SEM_PARECER', message: 'Esta etapa não tem parecer.' };
  }
  if (stageIndex(stage) > stageIndex(current)) {
    return {
      ok: false,
      code: 'ETAPA_NAO_ALCANCADA',
      message: 'O ativo ainda não chegou a esta etapa.',
    };
  }
  const clean = text.trim();
  if (clean.length < 10) {
    return {
      ok: false,
      code: 'PARECER_CURTO',
      message: 'Escreva o parecer (ao menos 10 caracteres).',
    };
  }
  return { ok: true, text: clean };
}

/**
 * O resumo do quadro: quantos e quanto em cada coluna (as etapas abertas), os aprovados, os
 * reprovados e quantos estão em análise.
 */
export function prospectBoard(items: { stage: string; amount: number | null }[]) {
  const total = (list: { amount: number | null }[]) =>
    list.reduce((sum, i) => sum + (i.amount ?? 0), 0);
  const columns = PROSPECT_STAGES.map(({ id }) => {
    const inColumn = items.filter((i) => i.stage === id);
    return { column: id, count: inColumn.length, amount: total(inColumn) };
  });
  const approved = items.filter((i) => i.stage === WON_STAGE);
  const rejected = items.filter((i) => i.stage === LOST_STAGE);
  const open = items.filter((i) => !isProspectClosed(i.stage));
  return {
    columns,
    approved: { count: approved.length, amount: total(approved) },
    rejected: { count: rejected.length, amount: total(rejected) },
    openCount: open.length,
    openAmount: total(open),
  };
}

/** O parecer em vigor de cada etapa: o mais recente. */
export function currentOpinions<T extends { stage: string; at: Date }>(opinions: T[]): T[] {
  const latest = new Map<string, T>();
  for (const o of opinions) {
    const seen = latest.get(o.stage);
    if (!seen || o.at > seen.at) latest.set(o.stage, o);
  }
  return OPINION_STAGES.flatMap((s) => latest.get(s) ?? []);
}
