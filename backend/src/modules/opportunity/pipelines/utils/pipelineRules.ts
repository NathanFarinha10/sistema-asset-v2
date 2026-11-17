/**
 * As regras dos funis de Oportunidades (pacote oportunidades, decisões do usuário de
 * 16/11/2026 e 17/11/2026). Puras. O sistema anterior não tinha regra de mudança de etapa nem
 * motivo de perda, e tinha dois quadros que se contradiziam (armadilha 2); aqui a etapa é uma
 * só, com histórico, e cada funil tem uma etapa final de sucesso e uma de perda.
 *
 * - **Funil de fundos** (Investment Solutions e Fundos Discricionários, o mesmo processo em duas
 *   áreas): a oportunidade de um fundo novo, da originação até a proposta aprovada, que então
 *   vai para a estruturação.
 * - **Funil de investidores** (Relações com Investidores): o relacionamento com escritórios de
 *   investimento e pessoas físicas, que era o primeiro funil destas páginas.
 */

export const AREAS = ['investment_solutions', 'discricionarios', 'investidores'] as const;
export type Area = (typeof AREAS)[number];

/** As áreas que tocam fundos: estruturação e operacionalizados são só delas. */
export const FUND_AREAS = ['investment_solutions', 'discricionarios'] as const;
export type FundArea = (typeof FUND_AREAS)[number];

export const AREA_LABELS: Record<Area, string> = {
  investment_solutions: 'Investment Solutions',
  discricionarios: 'Fundos Discricionários',
  investidores: 'Relações com Investidores',
};

export interface Pipeline {
  stages: { id: string; label: string }[];
  /** A etapa final de sucesso e a de perda (esta exige o motivo). */
  won: string;
  lost: string;
}

const FUND_PIPELINE: Pipeline = {
  stages: [
    { id: 'originacao', label: 'Originação' },
    { id: 'analise', label: 'Análise preliminar' },
    { id: 'desenho', label: 'Desenho do produto' },
    { id: 'proposta', label: 'Proposta' },
    { id: 'aprovada', label: 'Aprovada' },
    { id: 'descartada', label: 'Descartada' },
  ],
  won: 'aprovada',
  lost: 'descartada',
};

const INVESTOR_PIPELINE: Pipeline = {
  stages: [
    { id: 'qualificacao', label: 'Qualificação' },
    { id: 'reuniao', label: 'Reunião' },
    { id: 'proposta', label: 'Proposta' },
    { id: 'negociacao', label: 'Negociação' },
    { id: 'ganha', label: 'Ganha' },
    { id: 'perdida', label: 'Perdida' },
  ],
  won: 'ganha',
  lost: 'perdida',
};

export const PIPELINES: Record<Area, Pipeline> = {
  investment_solutions: FUND_PIPELINE,
  discricionarios: FUND_PIPELINE,
  investidores: INVESTOR_PIPELINE,
};

export const isClosed = (pipeline: Pipeline, stage: string) =>
  stage === pipeline.won || stage === pipeline.lost;

export const stageLabel = (area: Area, stage: string) =>
  PIPELINES[area].stages.find((s) => s.id === stage)?.label ?? stage;

export type StageChange =
  | { ok: true; closedAt: Date | null; lostReason: string | null }
  | { ok: false; code: string; message: string };

/**
 * Mover de etapa: só para uma etapa do funil; a de perda exige o motivo; as finais marcam o
 * fechamento; reabrir (sair de uma final) limpa o fechamento e o motivo.
 */
export function planStageChange(
  pipeline: Pipeline,
  from: string,
  to: string,
  reason: string | null | undefined,
  now: Date,
): StageChange {
  if (!pipeline.stages.some((s) => s.id === to)) {
    return { ok: false, code: 'ETAPA_INVALIDA', message: 'Esta etapa não é deste funil.' };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_ETAPA', message: 'A oportunidade já está nesta etapa.' };
  }
  const motive = reason?.trim() ?? '';
  if (to === pipeline.lost && motive.length < 3) {
    return {
      ok: false,
      code: 'MOTIVO_OBRIGATORIO',
      message: 'Diga por que a oportunidade foi perdida ou descartada.',
    };
  }
  return {
    ok: true,
    closedAt: isClosed(pipeline, to) ? now : null,
    lostReason: to === pipeline.lost ? motive : null,
  };
}

export interface FunnelItem {
  stage: string;
  expectedAmount: number | null;
  probabilityPct: number | null;
}

/** O funil: quantas e quanto em cada etapa, e o valor ponderado pela probabilidade das abertas. */
export function funnelSummary(pipeline: Pipeline, items: FunnelItem[]) {
  const byStage = pipeline.stages.map(({ id: stage }) => {
    const inStage = items.filter((i) => i.stage === stage);
    return {
      stage,
      count: inStage.length,
      amount: inStage.reduce((s, i) => s + (i.expectedAmount ?? 0), 0),
    };
  });
  const open = items.filter(
    (i) => !isClosed(pipeline, i.stage) && pipeline.stages.some((s) => s.id === i.stage),
  );
  return {
    byStage,
    openCount: open.length,
    openAmount: open.reduce((s, i) => s + (i.expectedAmount ?? 0), 0),
    weightedAmount: open.reduce(
      (s, i) => s + (i.expectedAmount ?? 0) * ((i.probabilityPct ?? 0) / 100),
      0,
    ),
    withoutAmount: open.filter((i) => i.expectedAmount === null).length,
  };
}

/* ------------------------------------- estruturação ------------------------------------- */

/** O modelo de estruturação do sistema anterior (`FUND_PIPELINE_TEMPLATE`): 6 fases, 57 atividades. */
export const STRUCTURING_TEMPLATE: {
  phase: string;
  stages: { stage: string; activities: string[] }[];
}[] = [
  {
    phase: 'Planejamento e concepção estratégica',
    stages: [
      {
        stage: 'Definição da estratégia',
        activities: [
          'Identificar oportunidade de mercado',
          'Definir parâmetros estratégicos',
          'Elaborar memorando interno de produto',
          'Submeter ao Comitê de Produtos',
        ],
      },
      {
        stage: 'Público-alvo e distribuição',
        activities: [
          'Classificar público-alvo conforme Res. CVM 175/2022',
          'Definir canais de distribuição',
          'Estabelecer aplicação mínima e movimentações',
          'Definir política de taxas',
        ],
      },
    ],
  },
  {
    phase: 'Estruturação jurídica e documental',
    stages: [
      {
        stage: 'Elaboração do regulamento',
        activities: [
          'Elaborar Regulamento com Administrador e Gestor',
          'Revisar com Compliance e jurídico',
          'Obter aprovação do Diretor Responsável',
        ],
      },
      {
        stage: 'Demais documentos',
        activities: [
          'Elaborar FIC, Lâmina e Políticas (Investimento, Riscos, Direito de Voto)',
          'Elaborar Contrato de Gestão, Distribuição, Termo de Adesão, KYC e Suitability',
          'Revisão jurídica',
          'Controle de versões',
        ],
      },
    ],
  },
  {
    phase: 'Registro na CVM e CNPJ',
    stages: [
      {
        stage: 'Registro na CVM',
        activities: [
          'Acessar sistema CVM Web',
          'Preencher formulário de constituição',
          'Enviar Regulamento e FIC',
          'Protocolar pedido',
          'Acompanhar análise (10–30 dias úteis)',
          'Responder exigências se houver',
        ],
      },
      {
        stage: 'Obtenção do CNPJ',
        activities: [
          'Solicitar CNPJ à Receita Federal',
          'Registrar no sistema interno',
          'Comunicar Custodiante e Distribuidor',
        ],
      },
      {
        stage: 'Certificação ANBIMA (quando aplicável)',
        activities: [
          'Enviar documentação à ANBIMA',
          'Aguardar aprovação',
          'Incorporar Selo nos materiais',
        ],
      },
    ],
  },
  {
    phase: 'Estrutura operacional',
    stages: [
      {
        stage: 'Configuração nos sistemas',
        activities: [
          'Cadastrar fundo no sistema de carteiras',
          'Configurar benchmark e limites',
          'Parametrizar sistema de risco',
          'Configurar alertas automáticos',
        ],
      },
      {
        stage: 'Abertura de contas',
        activities: [
          'Abrir contas de custódia e liquidação',
          'Cadastrar nas plataformas de negociação',
          'Verificar integração sistêmica',
          'Testar operações simuladas',
        ],
      },
      {
        stage: 'Onboarding de distribuidores',
        activities: [
          'Enviar documentos ao distribuidor',
          'Realizar treinamento comercial',
          'Validar fluxo de aplicação e resgate',
          'Assinar contrato de distribuição',
        ],
      },
    ],
  },
  {
    phase: 'Compliance e risco',
    stages: [
      {
        stage: 'Revisão pré-operacional',
        activities: [
          'Executar checklist de conformidade regulatória',
          'Verificar conformidade dos materiais com Código ANBIMA',
          'Verificar PLD/FT e Suitability',
          'Emitir parecer formal de Compliance',
        ],
      },
      {
        stage: 'Aprovação do Comitê de Risco',
        activities: [
          'Submeter Política de Gestão de Riscos',
          'Submeter limites de VaR, drawdown e concentração',
          'Submeter plano de liquidez',
          'Registrar aprovação em ata',
        ],
      },
    ],
  },
  {
    phase: 'Captação e início das operações',
    stages: [
      {
        stage: 'Captação semente',
        activities: [
          'Verificar patrimônio mínimo CVM',
          'Coordenar captação com investidores âncora',
          'Monitorar patrimônio líquido diariamente',
        ],
      },
      {
        stage: 'Início das operações',
        activities: [
          'Iniciar alocação conforme Política de Investimento',
          'Elaborar racional de alocação inicial',
          'Realizar primeira reconciliação com Custodiante',
          'Verificar enquadramento regulatório',
        ],
      },
      {
        stage: 'Comunicações obrigatórias',
        activities: [
          'Comunicar CVM sobre início da captação',
          'Publicar na ANBIMA se aplicável',
          'Atualizar website da gestora',
        ],
      },
    ],
  },
];

/** As atividades do modelo, numeradas, para criar o fundo em estruturação. */
export function structuringActivities() {
  return STRUCTURING_TEMPLATE.flatMap((p, phaseIndex) =>
    p.stages.flatMap((s, stageIndex) =>
      s.activities.map((title, order) => ({
        phaseOrder: phaseIndex + 1,
        phase: p.phase,
        stageOrder: stageIndex + 1,
        stage: s.stage,
        order: order + 1,
        title,
      })),
    ),
  );
}

export interface ActivityState {
  phaseOrder: number;
  phase: string;
  status: string;
}

/** Progresso = concluídas ÷ total; a fase atual é a primeira com atividade aberta (regra 7). */
export function structuringProgress(activities: ActivityState[]) {
  const done = activities.filter((a) => a.status === 'concluida').length;
  const ordered = [...activities].sort((a, b) => a.phaseOrder - b.phaseOrder);
  const open = ordered.find((a) => a.status !== 'concluida');
  return {
    total: activities.length,
    done,
    pct: activities.length ? Math.round((done / activities.length) * 100) : 0,
    currentPhase: open?.phase ?? ordered[ordered.length - 1]?.phase ?? null,
  };
}

/* ---------------------------------- operacionalizados ---------------------------------- */

/**
 * O PL somado dos fundos operacionalizados (`somarPL`, regra 2): o fundo sem carteira entra
 * como zero e é contado, para o total não parecer fechado; PL negativo entra como está.
 */
export function sumOperationalPl(funds: { netAssets: number | null }[]) {
  return {
    total: funds.reduce((s, f) => s + (f.netAssets ?? 0), 0),
    withoutPortfolio: funds.filter((f) => f.netAssets === null).length,
  };
}

/** Quanto da meta o PL de hoje cobre; sem PL, não há como dizer. */
export function targetCoverage(target: number, netAssets: number | null) {
  if (netAssets === null) return { pct: null, gap: null };
  return { pct: target > 0 ? netAssets / target : null, gap: target - netAssets };
}
