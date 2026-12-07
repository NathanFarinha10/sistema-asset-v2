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

import { isValidArea } from '@shared/domain/areas';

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
  /**
   * A etapa em que a proposta já está aprovada e o fundo segue para a estruturação: pede a data
   * do comitê e quem aprovou, e põe o fundo na aba Estruturação sozinha. Só o funil de fundos tem.
   */
  approval: string | null;
}

/**
 * O funil de fundos desde 7/12/2026: Originação, Análise e Viabilidade, Comitê de Produtos,
 * Termos e Proposta, Estruturação e Conclusão (o sucesso final). A Reprovada é a saída (antes,
 * Descartada) e exige o motivo. O que cada etapa deve conter o usuário define em outra rodada.
 */
const FUND_PIPELINE: Pipeline = {
  stages: [
    { id: 'originacao', label: 'Originação' },
    { id: 'analise_viabilidade', label: 'Análise e Viabilidade' },
    { id: 'comite', label: 'Comitê de Produtos' },
    { id: 'termos_proposta', label: 'Termos e Proposta' },
    { id: 'estruturacao', label: 'Estruturação' },
    { id: 'conclusao', label: 'Conclusão' },
    { id: 'reprovada', label: 'Reprovada' },
  ],
  won: 'conclusao',
  lost: 'reprovada',
  approval: 'estruturacao',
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
  approval: null,
};

export const PIPELINES: Record<Area, Pipeline> = {
  investment_solutions: FUND_PIPELINE,
  discricionarios: FUND_PIPELINE,
  investidores: INVESTOR_PIPELINE,
};

/** As filas que recebem a oportunidade de fundo (7/12/2026): só a Análise. */
export const FUND_QUEUES = ['analise'] as const;

export type FundOwnerPlan =
  | { ok: true; ownerId: string | null; queue: string | null }
  | { ok: false; code: string; message: string };

/**
 * De quem é a oportunidade de fundo (7/12/2026): de quem a cria ("Eu") ou de uma fila de
 * Atividades, nunca de outro usuário escolhido. Com fila, não há responsável até alguém puxar o
 * item; quem puxa passa a responder pela oportunidade. Devolve a recusa com código estável.
 */
export function planFundOwner(input: {
  queue: string | null;
  ownerId: string | null;
  actorId: string | null;
}): FundOwnerPlan {
  const queue = input.queue?.trim() || null;
  if (queue && input.ownerId) {
    return {
      ok: false,
      code: 'RESPONSAVEL_E_FILA',
      message: 'Escolha uma fila ou fique com a oportunidade, não os dois.',
    };
  }
  if (queue) {
    return (FUND_QUEUES as readonly string[]).includes(queue) && isValidArea(queue)
      ? { ok: true, ownerId: null, queue }
      : { ok: false, code: 'FILA_INVALIDA', message: 'Esta fila não existe.' };
  }
  if (input.ownerId && input.ownerId !== input.actorId) {
    return {
      ok: false,
      code: 'RESPONSAVEL_DEVE_SER_FILA',
      message: 'Nos funis de fundos o responsável é você ou uma fila, não outro usuário.',
    };
  }
  return { ok: true, ownerId: input.actorId, queue: null };
}

export type ReassignPlan =
  | { ok: true; ownerId: string | null; queue: string | null }
  | { ok: false; code: string; message: string };

/**
 * Repassar a oportunidade de fundo a outro responsável conforme ela avança (7/12/2026): a áreas
 * diferentes cabem etapas diferentes. O destino é uma pessoa (a atividade cai nas tarefas dela) ou
 * uma fila de qualquer área (o item abre na fila, até alguém puxar). Repassar a quem já responde
 * não muda nada e é recusado.
 */
export function planReassign(input: {
  queue: string | null;
  userId: string | null;
  current: { ownerId: string | null; queue: string | null; pulledBy: string | null };
}): ReassignPlan {
  const queue = input.queue?.trim() || null;
  const { userId, current } = input;
  if ((queue && userId) || (!queue && !userId)) {
    return { ok: false, code: 'DESTINO_INVALIDO', message: 'Escolha uma pessoa ou uma fila.' };
  }
  if (queue) {
    if (!isValidArea(queue)) {
      return { ok: false, code: 'FILA_INVALIDA', message: 'Esta fila não existe.' };
    }
    if (current.queue === queue && !current.ownerId && !current.pulledBy) {
      return {
        ok: false,
        code: 'MESMO_RESPONSAVEL',
        message: 'Esta fila já responde pela oportunidade.',
      };
    }
    return { ok: true, ownerId: null, queue };
  }
  if (userId === current.ownerId || (!current.ownerId && userId === current.pulledBy)) {
    return {
      ok: false,
      code: 'MESMO_RESPONSAVEL',
      message: 'Esta pessoa já responde pela oportunidade.',
    };
  }
  return { ok: true, ownerId: userId, queue: null };
}

/** O cliente ou parceiro do fundo é um texto obrigatório (7/12/2026). */
export function clientNameProblem(
  name: string | null | undefined,
): { code: string; message: string } | null {
  return (name?.trim().length ?? 0) >= 2
    ? null
    : { code: 'CLIENTE_OBRIGATORIO', message: 'Informe o cliente ou parceiro.' };
}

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

/**
 * O que a mudança de etapa faz com o fundo em estruturação (7/12/2026): quem chega à etapa de
 * estruturação ganha (ou retoma) o seu fundo em estruturação; quem sai dela o encerra, concluído
 * se foi para a Conclusão e cancelado se foi reprovado ou voltou a uma etapa anterior.
 */
export type StructuringMove =
  { kind: 'enter' } | { kind: 'leave'; status: 'concluido' | 'cancelado' } | null;

export function planStructuringMove(pipeline: Pipeline, from: string, to: string): StructuringMove {
  if (!pipeline.approval || from === to) return null;
  if (to === pipeline.approval) return { kind: 'enter' };
  if (from === pipeline.approval) {
    return { kind: 'leave', status: to === pipeline.won ? 'concluido' : 'cancelado' };
  }
  return null;
}

/* --------------------------------- critérios de etapa --------------------------------- */

export const DOCUMENT_TYPES = [
  'estudo_viabilidade',
  'term_sheet',
  'proposta',
  'apresentacao',
  'parecer_juridico',
  'rating',
  'regulamento',
  'ata_comite',
  'parecer_analise',
  'due_diligence',
  'demonstracoes_financeiras',
  'lamina',
  'outro',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  estudo_viabilidade: 'Estudo de viabilidade',
  term_sheet: 'Term sheet',
  proposta: 'Proposta',
  apresentacao: 'Apresentação',
  parecer_juridico: 'Parecer jurídico',
  rating: 'Rating',
  regulamento: 'Regulamento',
  ata_comite: 'Ata do comitê',
  parecer_analise: 'Parecer de análise',
  due_diligence: 'Relatório de due diligence',
  demonstracoes_financeiras: 'Demonstrações financeiras',
  lamina: 'Lâmina',
  outro: 'Outro',
};

/** Os papéis no fundo em desenho; os cinco primeiros são prestadores da ficha do Cadastro. */
export const PARTICIPANT_ROLES = [
  'administrador',
  'custodiante',
  'auditor',
  'escriturador',
  'distribuidor',
  'assessor_juridico',
  'agencia_rating',
  'outro',
] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export const PARTICIPANT_ROLE_LABELS: Record<ParticipantRole, string> = {
  administrador: 'Administrador',
  custodiante: 'Custodiante',
  auditor: 'Auditor',
  escriturador: 'Escriturador',
  distribuidor: 'Distribuidor',
  assessor_juridico: 'Assessor jurídico',
  agencia_rating: 'Agência de rating',
  outro: 'Outro',
};

export const VERDICTS = ['viavel', 'viavel_com_ressalvas', 'inviavel'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  viavel: 'Viável',
  viavel_com_ressalvas: 'Viável com ressalvas',
  inviavel: 'Inviável',
};

/** Os tipos de classe de cotas que o estudo de viabilidade pode propor. */
export const VIABILITY_CLASS_TYPES = [
  'unica',
  'senior',
  'mezanino',
  'subordinada',
  'outra',
] as const;
export type ViabilityClassType = (typeof VIABILITY_CLASS_TYPES)[number];

export const VIABILITY_CLASS_TYPE_LABELS: Record<ViabilityClassType, string> = {
  unica: 'Classe única',
  senior: 'Sênior',
  mezanino: 'Mezanino',
  subordinada: 'Subordinada',
  outra: 'Outra',
};

/**
 * O que se sabe da oportunidade para conferir os requisitos de etapa: os documentos, o parecer
 * da viabilidade, as aprovações registradas e os itens do checklist.
 */
export interface GateFacts {
  documentTypes: string[];
  /** O parecer da viabilidade vigente, se houver. */
  verdict: string | null;
  /** As aprovações vigentes, como `etapa:aprovacao`. */
  approvals: string[];
  /** Os itens do checklist marcados, como `etapa:item`. */
  checked: string[];
}

export interface Criterion {
  id: string;
  label: string;
  met: boolean;
}

/** Um requisito de informação: sem ele a oportunidade não sai da etapa. */
interface InfoSpec {
  id: string;
  label: string;
  met: (facts: GateFacts) => boolean;
}

interface StageSpec {
  info: InfoSpec[];
  /** Aprovações de uma pessoa (que não seja quem criou a oportunidade); todas bloqueiam. */
  approvals: { id: string; label: string }[];
  /** Tarefas da etapa: marcar é registro, não bloqueia. */
  checklist: { id: string; label: string }[];
}

const has = (facts: GateFacts, ...types: string[]) =>
  types.some((t) => facts.documentTypes.includes(t));

/**
 * O que cada etapa do funil de fundos pede (proposta do usuário validada em 7/12/2026): as
 * informações necessárias, as aprovações (de outra pessoa) e o checklist de tarefas. Bloqueiam a
 * saída da etapa para a seguinte: as informações (o estudo e o registro da viabilidade, a proposta
 * ou o term sheet) e todas as aprovações. O checklist só registra. O parecer pode ser negativo: a
 * decisão é do Comitê.
 * O conteúdo é do usuário; mudar aqui muda a tela e o bloqueio.
 */
export const FUND_STAGE_SPECS: Record<string, StageSpec> = {
  originacao: {
    info: [],
    approvals: [],
    checklist: [
      { id: 'reuniao', label: 'Reunião inicial feita' },
      { id: 'escopo', label: 'Escopo e objetivo do cliente registrados' },
      { id: 'fila', label: 'Responsável (fila) definido' },
    ],
  },
  // Só apresentar o estudo basta (7/12/2026): sem checklist, e o parecer, qualquer que seja,
  // não impede o Comitê, que é quem decide.
  analise_viabilidade: {
    info: [
      {
        id: 'estudo',
        label: 'Estudo de viabilidade anexado',
        met: (f) => has(f, 'estudo_viabilidade'),
      },
      {
        id: 'parecer',
        label: 'Viabilidade registrada, com o parecer',
        met: (f) => f.verdict !== null,
      },
    ],
    approvals: [],
    checklist: [],
  },
  comite: {
    info: [],
    approvals: [{ id: 'comite', label: 'Decisão do Comitê de Produtos' }],
    checklist: [
      { id: 'pauta', label: 'Pauta enviada ao comitê' },
      { id: 'apresentacao', label: 'Apresentação preparada' },
      { id: 'condicionantes', label: 'Decisão e condicionantes registradas' },
    ],
  },
  termos_proposta: {
    info: [
      {
        id: 'proposta',
        label: 'Proposta ou term sheet anexado',
        met: (f) => has(f, 'proposta', 'term_sheet'),
      },
    ],
    approvals: [
      { id: 'proposta_interna', label: 'Aprovação interna da proposta' },
      { id: 'aceite_cliente', label: 'Aceite do cliente' },
    ],
    checklist: [
      { id: 'minuta', label: 'Minuta enviada ao cliente' },
      { id: 'ajustes', label: 'Ajustes negociados' },
    ],
  },
  estruturacao: {
    info: [],
    approvals: [
      { id: 'juridico', label: 'Aprovação do jurídico' },
      { id: 'compliance', label: 'Aprovação do compliance' },
      { id: 'risco', label: 'Aprovação do risco' },
    ],
    // As 6 fases e 57 atividades da estruturação vivem na aba Estruturação.
    checklist: [],
  },
  conclusao: {
    info: [],
    approvals: [],
    checklist: [{ id: 'inicio', label: 'Primeira cota e captação iniciadas' }],
  },
};

/** O requisito da etapa em forma de lista: informação, aprovação e checklist, cada um com o `met`. */
export interface StageRequirement {
  stage: string;
  info: { id: string; label: string; met: boolean }[];
  approvals: { id: string; label: string; met: boolean }[];
  checklist: { id: string; label: string; met: boolean }[];
}

export function stageRequirements(
  pipeline: Pipeline,
  stage: string,
  facts: GateFacts,
): StageRequirement | null {
  if (pipeline !== FUND_PIPELINE) return null;
  const spec = FUND_STAGE_SPECS[stage];
  if (!spec) return null;
  return {
    stage,
    info: spec.info.map((i) => ({ id: i.id, label: i.label, met: i.met(facts) })),
    approvals: spec.approvals.map((a) => ({
      id: a.id,
      label: a.label,
      met: facts.approvals.includes(`${stage}:${a.id}`),
    })),
    checklist: spec.checklist.map((c) => ({
      id: c.id,
      label: c.label,
      met: facts.checked.includes(`${stage}:${c.id}`),
    })),
  };
}

/** A aprovação e o item do checklist existem na etapa? (para validar o que chega pela API) */
export const isApprovalOf = (stage: string, id: string) =>
  Boolean(FUND_STAGE_SPECS[stage]?.approvals.some((a) => a.id === id));
/** O nome da aprovação da etapa, ou `null` se ela não existe. */
export const approvalLabel = (stage: string, id: string) =>
  FUND_STAGE_SPECS[stage]?.approvals.find((a) => a.id === id)?.label ?? null;
export const isChecklistItemOf = (stage: string, id: string) =>
  Boolean(FUND_STAGE_SPECS[stage]?.checklist.some((c) => c.id === id));

/**
 * O que falta para ir de `from` a `to` (bloqueia): para cada etapa aberta que se deixa para trás,
 * as informações e as aprovações. Voltar, reprovar e o funil de investidores não têm
 * critério. Pular etapas pede o de todas as puladas.
 */
export function stageCriteria(
  pipeline: Pipeline,
  from: string,
  to: string,
  facts: GateFacts,
): Criterion[] {
  if (pipeline !== FUND_PIPELINE || to === pipeline.lost) return [];
  const order = pipeline.stages.map((s) => s.id);
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (fromIndex < 0 || toIndex <= fromIndex) return [];
  const criteria: Criterion[] = [];
  for (const stage of order.slice(fromIndex, toIndex)) {
    const requirement = stageRequirements(pipeline, stage, facts);
    if (!requirement) continue;
    criteria.push(
      ...requirement.info.map((i) => ({ id: `${stage}:${i.id}`, label: i.label, met: i.met })),
      ...requirement.approvals.map((a) => ({
        id: `${stage}:${a.id}`,
        label: a.label,
        met: a.met,
      })),
    );
  }
  return criteria;
}

/** A mensagem de bloqueio: o que falta, em uma frase; `null` se tudo foi cumprido. */
export function missingCriteria(criteria: Criterion[]): string | null {
  const missing = criteria.filter((c) => !c.met).map((c) => c.label.toLowerCase());
  if (missing.length === 0) return null;
  return `Para mover, falta: ${missing.join('; ')}.`;
}

/** A etapa aberta que vem depois (a de perda nunca é a próxima); `null` se não há. */
export function nextStage(pipeline: Pipeline, stage: string): string | null {
  const order = pipeline.stages.map((s) => s.id);
  const next = order[order.indexOf(stage) + 1];
  return next && next !== pipeline.lost ? next : null;
}

export type AdvancePlan = { advance: true; to: string } | { advance: false; reason: string | null };

/**
 * O que a aprovação dada faz com a etapa (7/12/2026): quando a oportunidade ainda está na etapa da
 * aprovação e todas as aprovações dela estão dadas, avança para a próxima, se o resto do que a
 * etapa pede (as informações) está cumprido. Se não, fica onde está, com o que falta como razão.
 */
export function planAdvanceAfterApproval(
  pipeline: Pipeline,
  current: string,
  approvedStage: string,
  facts: GateFacts,
): AdvancePlan {
  if (current !== approvedStage) return { advance: false, reason: null };
  const requirement = stageRequirements(pipeline, current, facts);
  if (!requirement || requirement.approvals.some((a) => !a.met)) {
    return { advance: false, reason: null };
  }
  const to = nextStage(pipeline, current);
  if (!to) return { advance: false, reason: null };
  const missing = missingCriteria(stageCriteria(pipeline, current, to, facts));
  return missing ? { advance: false, reason: missing } : { advance: true, to };
}
/* ----------------------------------- leitura do funil ----------------------------------- */

export interface StageEventFact {
  opportunityId: string;
  toStage: string;
  at: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Como o funil anda (métricas do pacote oportunidades, 17/11/2026), a partir do histórico de
 * etapas:
 * - **tempo médio na etapa**: média dos dias entre entrar numa etapa e sair dela, só das
 *   passagens já encerradas (quem ainda está na etapa é contado à parte);
 * - **taxa de sucesso**: encerradas com sucesso ÷ encerradas (sucesso + perda);
 * - **motivos de perda**: os motivos digitados, agrupados sem diferenciar maiúsculas.
 */
export function funnelReading(
  pipeline: Pipeline,
  events: StageEventFact[],
  closed: { stage: string; lostReason: string | null }[],
) {
  const byOpportunity = new Map<string, StageEventFact[]>();
  for (const e of events) {
    const list = byOpportunity.get(e.opportunityId) ?? [];
    list.push(e);
    byOpportunity.set(e.opportunityId, list);
  }
  const durations = new Map<string, number[]>();
  const ongoing = new Map<string, number>();
  for (const list of byOpportunity.values()) {
    const ordered = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
    ordered.forEach((e, index) => {
      const next = ordered[index + 1];
      if (next) {
        const days = (next.at.getTime() - e.at.getTime()) / DAY_MS;
        durations.set(e.toStage, [...(durations.get(e.toStage) ?? []), days]);
      } else {
        ongoing.set(e.toStage, (ongoing.get(e.toStage) ?? 0) + 1);
      }
    });
  }
  const stages = pipeline.stages
    .filter((s) => !isClosed(pipeline, s.id))
    .map((s) => {
      const list = durations.get(s.id) ?? [];
      return {
        stage: s.id,
        passages: list.length,
        averageDays: list.length ? list.reduce((a, b) => a + b, 0) / list.length : null,
        current: ongoing.get(s.id) ?? 0,
      };
    });
  const won = closed.filter((c) => c.stage === pipeline.won).length;
  const lost = closed.filter((c) => c.stage === pipeline.lost);
  const reasons = new Map<string, { reason: string; count: number }>();
  for (const c of lost) {
    const text = c.lostReason?.trim() || 'Sem motivo';
    const key = text.toLocaleLowerCase('pt-BR');
    const current = reasons.get(key);
    reasons.set(key, { reason: current?.reason ?? text, count: (current?.count ?? 0) + 1 });
  }
  return {
    stages,
    won,
    lost: lost.length,
    successRate: won + lost.length > 0 ? won / (won + lost.length) : null,
    lossReasons: [...reasons.values()].sort(
      (a, b) => b.count - a.count || a.reason.localeCompare(b.reason),
    ),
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

/** Atividades pendentes com prazo vencido (o prazo é o dia; vence no dia seguinte). */
export function overdueActivities(
  activities: { status: string; dueDate: string | null }[],
  today: string,
) {
  return activities.filter(
    (a) => a.status !== 'concluida' && a.dueDate !== null && a.dueDate < today,
  ).length;
}

interface ActivityTaskState {
  status: string;
  ownerId: string | null;
  dueDate: string | null;
}

/** A atividade vira tarefa em Atividades quando tem responsável e prazo e está pendente. */
export const activityNeedsTask = (a: ActivityTaskState) =>
  a.status === 'pendente' && a.ownerId !== null && a.dueDate !== null;

/**
 * O que a mudança da atividade faz com a tarefa dela em Atividades (decisão do usuário de
 * 17/11/2026): concluir resolve a tarefa; trocar o responsável ou o prazo cancela a tarefa
 * antiga e abre outra; tirar o responsável ou o prazo, ou reabrir sem eles, cancela.
 */
export function planActivityTask(
  before: ActivityTaskState,
  after: ActivityTaskState,
): {
  close: { status: 'RESOLVED' | 'CANCELED'; comment: string } | null;
  open: boolean;
} {
  const had = activityNeedsTask(before);
  const needs = activityNeedsTask(after);
  const changed = before.ownerId !== after.ownerId || before.dueDate !== after.dueDate;
  const close =
    had && (!needs || changed)
      ? after.status === 'concluida'
        ? { status: 'RESOLVED' as const, comment: 'Concluída no checklist do fundo.' }
        : {
            status: 'CANCELED' as const,
            comment: needs
              ? 'O responsável ou o prazo mudou; abriu-se outra tarefa.'
              : 'A atividade ficou sem responsável ou sem prazo.',
          }
      : null;
  return { close, open: needs && (!had || changed) };
}

/** A página de cada área de fundos, para a tarefa levar ao fundo em estruturação. */
export const FUND_AREA_ROUTES: Record<FundArea, string> = {
  investment_solutions: '/oportunidades/investment-solutions',
  discricionarios: '/oportunidades/discricionarios',
};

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
