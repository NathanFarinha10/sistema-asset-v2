/**
 * Novos Ativos (pedido do usuário de 17/11/2026): as esteiras de análise de um ativo antes da
 * esteira de Trading, uma por tipo. Puras. O sistema anterior não tinha nada antes da esteira (o
 * ativo nascia na solicitação; pacote oportunidades, "Prospecção de Ativos"); o desenho é novo.
 *
 * - Cada esteira tem etapas em ordem e um checklist por etapa; termina na **recomendação** da
 *   mesa (sucesso) ou no **descarte** (perda, com motivo). O comitê formal fica na esteira de
 *   Trading, para não haver dois.
 * - Os critérios bloqueiam: entrar numa etapa pede o checklist das anteriores feito (ou "não se
 *   aplica", com o porquê); recomendar pede também os dados que a esteira de Trading precisa e o
 *   parecer de análise anexado.
 */

export const TRACKS = ['credito', 'fundos'] as const;
export type Track = (typeof TRACKS)[number];

interface TrackStage {
  id: string;
  label: string;
  /** O checklist da etapa; vazio nas etapas finais. */
  checks: string[];
}

export interface TrackSpec {
  label: string;
  /** As categorias do Cadastro que a esteira cobre. */
  categories: { id: string; label: string }[];
  /** Quem é a contraparte: o emissor (crédito) ou o gestor (fundos). */
  counterparty: string;
  /** O que é o código: o do papel ou o CNPJ do fundo. */
  code: string;
  desk: string;
  stages: TrackStage[];
  won: string;
  lost: string;
}

export const TRACK_SPECS: Record<Track, TrackSpec> = {
  credito: {
    label: 'Crédito estruturado',
    categories: [
      { id: 'cri', label: 'CRI' },
      { id: 'cra', label: 'CRA' },
      { id: 'debenture', label: 'Debênture' },
      { id: 'ccb', label: 'CCB' },
      { id: 'cci', label: 'CCI' },
      { id: 'nota_comercial', label: 'Nota comercial' },
      { id: 'credito_outro', label: 'Outro crédito' },
    ],
    counterparty: 'Emissor ou devedor',
    code: 'Código do papel (CETIP ou ISIN)',
    desk: 'credito',
    stages: [
      {
        id: 'originacao',
        label: 'Originação',
        checks: [
          'Identificar o emissor, o devedor e o originador',
          'Receber o material da oferta (term sheet, apresentação)',
        ],
      },
      {
        id: 'analise_preliminar',
        label: 'Análise preliminar',
        checks: [
          'Conferir a aderência à política de investimento e ao mandato dos fundos',
          'Conferir os limites de concentração por emissor e grupo econômico',
          'Primeira leitura de risco: setor, porte e alavancagem',
        ],
      },
      {
        id: 'due_diligence',
        label: 'Due diligence',
        checks: [
          'Analisar o lastro (contratos, recebíveis, carteira)',
          'Analisar as garantias (alienação, cessão, aval, fundo de reserva)',
          'Due diligence jurídica (escritura, termo de securitização)',
          'Conferir o rating externo, se houver',
        ],
      },
      {
        id: 'credito',
        label: 'Análise de crédito',
        checks: [
          'Análise financeira do devedor (demonstrações, fluxo de caixa)',
          'Estresse do fluxo e cobertura das garantias',
          'Rating interno proposto',
        ],
      },
      {
        id: 'termos',
        label: 'Termos',
        checks: [
          'Taxa, indexador, prazo e amortização',
          'Covenants e eventos de vencimento antecipado',
          'Volume e fundos de destino',
        ],
      },
      { id: 'recomendado', label: 'Recomendado', checks: [] },
      { id: 'descartado', label: 'Descartado', checks: [] },
    ],
    won: 'recomendado',
    lost: 'descartado',
  },
  fundos: {
    label: 'Cotas de fundos',
    categories: [
      { id: 'cota_fidc', label: 'Cota de FIDC' },
      { id: 'cota_fii', label: 'Cota de FII' },
      { id: 'cota_fundo', label: 'Cota de outro fundo' },
    ],
    counterparty: 'Gestor',
    code: 'CNPJ do fundo',
    desk: 'renda-variavel',
    stages: [
      {
        id: 'originacao',
        label: 'Originação',
        checks: [
          'Identificar o fundo, o gestor e o administrador',
          'Receber o regulamento, a lâmina e a apresentação',
        ],
      },
      {
        id: 'regulamento',
        label: 'Regulamento',
        checks: [
          'Política de investimento e público-alvo',
          'Taxas: gestão, performance e administração',
          'Prazos de cotização, liquidação e carência',
          'Subordinação e eventos de avaliação (FIDC)',
        ],
      },
      {
        id: 'gestor',
        label: 'Due diligence do gestor',
        checks: [
          'Questionário ANBIMA de due diligence',
          'Histórico, equipe e processo de investimento',
          'Compliance, risco e PLD',
        ],
      },
      {
        id: 'carteira',
        label: 'Carteira e performance',
        checks: [
          'Composição e concentração da carteira',
          'Performance e volatilidade contra o benchmark',
          'Liquidez do fundo e do passivo',
        ],
      },
      { id: 'recomendado', label: 'Recomendado', checks: [] },
      { id: 'descartado', label: 'Descartado', checks: [] },
    ],
    won: 'recomendado',
    lost: 'descartado',
  },
};

export const isProspectClosed = (spec: TrackSpec, stage: string) =>
  stage === spec.won || stage === spec.lost;

export const prospectStageLabel = (track: Track, stage: string) =>
  TRACK_SPECS[track].stages.find((s) => s.id === stage)?.label ?? stage;

/** O checklist da esteira, numerado, para criar o ativo em análise. */
export function trackChecks(track: Track) {
  return TRACK_SPECS[track].stages.flatMap((s) =>
    s.checks.map((title, index) => ({ stage: s.id, order: index + 1, title })),
  );
}

export const CHECK_STATUSES = ['pendente', 'feito', 'nao_se_aplica'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

/** O que se sabe do ativo para os critérios de etapa. */
export interface ProspectFacts {
  checks: { stage: string; status: string }[];
  documentTypes: string[];
  category: string | null;
  counterpartyName: string | null;
  amount: number | null;
  code: string | null;
  indexer: string | null;
  rate: number | null;
  maturityDate: string | null;
  /** A recomendação digitada ao recomendar. */
  recommendation: string | null;
}

export interface ProspectCriterion {
  id: string;
  label: string;
  met: boolean;
}

/**
 * Os critérios para entrar numa etapa: o checklist das etapas anteriores resolvido (feito ou
 * "não se aplica"); para recomendar, também os dados que a esteira de Trading pede (no crédito:
 * emissor, valor, indexador, taxa e vencimento; nos fundos: gestor, valor e o CNPJ do fundo), o
 * parecer de análise anexado e a recomendação. O descarte só pede o motivo (em `planProspectMove`).
 */
export function prospectCriteria(
  track: Track,
  stage: string,
  facts: ProspectFacts,
): ProspectCriterion[] {
  const spec = TRACK_SPECS[track];
  if (stage === spec.lost) return [];
  const index = spec.stages.findIndex((s) => s.id === stage);
  if (index <= 0) return [];
  const earlier = spec.stages.slice(0, index).filter((s) => s.checks.length > 0);
  const criteria: ProspectCriterion[] = earlier.map((s) => ({
    id: `checklist:${s.id}`,
    label: `Checklist de ${s.label.toLowerCase()} resolvido`,
    met: facts.checks
      .filter((c) => c.stage === s.id)
      .every((c) => c.status === 'feito' || c.status === 'nao_se_aplica'),
  }));
  if (stage !== spec.won) return criteria;
  const filled = (value: unknown) => value !== null && value !== undefined && value !== '';
  const fields: [string, string, unknown][] =
    track === 'credito'
      ? [
          ['emissor', 'Emissor ou devedor', facts.counterpartyName],
          ['valor', 'Valor proposto', facts.amount],
          ['indexador', 'Indexador', facts.indexer],
          ['taxa', 'Taxa', facts.rate],
          ['vencimento', 'Vencimento', facts.maturityDate],
        ]
      : [
          ['gestor', 'Gestor', facts.counterpartyName],
          ['valor', 'Valor proposto', facts.amount],
          ['codigo', 'CNPJ do fundo', facts.code],
        ];
  return [
    ...criteria,
    ...fields.map(([id, label, value]) => ({ id, label, met: filled(value) })),
    {
      id: 'parecer',
      label: 'Parecer de análise anexado',
      met: facts.documentTypes.includes('parecer_analise'),
    },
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
 * Mover o ativo: só para uma etapa da esteira; a perda pede o motivo; os critérios da etapa
 * bloqueiam; as finais fecham; voltar a uma etapa aberta reabre e limpa o motivo.
 */
export function planProspectMove(
  track: Track,
  from: string,
  to: string,
  input: { reason?: string | null; recommendation?: string | null },
  facts: ProspectFacts,
  now: Date,
): ProspectMove {
  const spec = TRACK_SPECS[track];
  if (!spec.stages.some((s) => s.id === to)) {
    return { ok: false, code: 'ETAPA_INVALIDA', message: 'Esta etapa não é desta esteira.' };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_ETAPA', message: 'O ativo já está nesta etapa.' };
  }
  const reason = input.reason?.trim() ?? '';
  if (to === spec.lost && reason.length < 3) {
    return {
      ok: false,
      code: 'MOTIVO_OBRIGATORIO',
      message: 'Diga por que o ativo foi descartado.',
    };
  }
  const recommendation = to === spec.won ? (input.recommendation?.trim() ?? '') : null;
  const missing = prospectCriteria(track, to, { ...facts, recommendation }).filter((c) => !c.met);
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'CRITERIO_PENDENTE',
      message: `Para mover, falta: ${missing.map((c) => c.label.toLowerCase()).join('; ')}.`,
    };
  }
  return {
    ok: true,
    closedAt: isProspectClosed(spec, to) ? now : null,
    lostReason: to === spec.lost ? reason : null,
    recommendation: to === spec.won ? recommendation : null,
  };
}

/** O resumo da esteira: quantos e quanto em cada etapa, e quantos em análise. */
export function prospectSummary(track: Track, items: { stage: string; amount: number | null }[]) {
  const spec = TRACK_SPECS[track];
  const byStage = spec.stages.map(({ id }) => {
    const inStage = items.filter((i) => i.stage === id);
    return {
      stage: id,
      count: inStage.length,
      amount: inStage.reduce((s, i) => s + (i.amount ?? 0), 0),
    };
  });
  const open = items.filter(
    (i) => !isProspectClosed(spec, i.stage) && spec.stages.some((s) => s.id === i.stage),
  );
  return {
    byStage,
    openCount: open.length,
    openAmount: open.reduce((s, i) => s + (i.amount ?? 0), 0),
  };
}

/** O que o checklist de cada etapa já resolveu (feitos + "não se aplica"), sobre o total. */
export function checklistProgress(checks: { stage: string; status: string }[]) {
  const resolved = checks.filter((c) => c.status !== 'pendente').length;
  return {
    total: checks.length,
    resolved,
    pct: checks.length ? Math.round((resolved / checks.length) * 100) : 0,
  };
}
