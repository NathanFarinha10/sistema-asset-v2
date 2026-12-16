import { openApprovalRequest } from '@shared/database/approvalRequests';
import { areaLabel } from '@shared/domain/areas';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import type { WorkItemDraft } from '@shared/database/workQueue';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/pipelineRepository';
import * as prospects from '../repositories/prospectRepository';
import type {
  ApprovalBody,
  ChecklistBody,
  CreateOpportunityBody,
  CreateTargetBody,
  DeleteBody,
  DocumentBody,
  MarkOperationalBody,
  MoveStageBody,
  ParticipantBody,
  AssignBody,
  UpdateActivityBody,
  UpdateOpportunityBody,
  UpdateStructuringBody,
  ViabilityBody,
} from '../schemas/pipelineSchemas';
import {
  approvalLabel,
  clientNameProblem,
  FUND_AREA_ROUTES,
  funnelReading,
  funnelSummary,
  isChecklistItemOf,
  missingCriteria,
  overdueActivities,
  PIPELINES,
  planActivityTask,
  planAdvanceAfterApproval,
  planFundOwner,
  planAssign,
  planStageChange,
  planStructuringMove,
  stageCriteria,
  stageRequirements,
  structuringActivities,
  structuringProgress,
  sumOperationalPl,
  targetCoverage,
  type Area,
  type FundArea,
  type GateFacts,
} from '../utils/pipelineRules';

/**
 * Os funis de Oportunidades (pacote oportunidades): o de fundos, em Investment Solutions e Fundos
 * Discricionários, e o de investidores, em Relações com Investidores. Escrever pede
 * `gerir_oportunidades` (na rota); aqui se conferem as referências e as regras de etapa.
 */

const pipelineOf = (area: string) => PIPELINES[area as Area];
const isFundArea = (area: string): area is FundArea => area in FUND_AREA_ROUTES;

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
export const ALLOWED_FILE_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
];
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const notFoundOpportunity = () =>
  fail(404, 'OPORTUNIDADE_NAO_ENCONTRADA', 'Oportunidade não encontrada.');
const notFoundStructuring = () =>
  fail(404, 'ESTRUTURACAO_NAO_ENCONTRADA', 'Fundo em estruturação não encontrado.');

async function checkRefs(body: {
  pessoa_id?: string | null;
  parte_id?: string | null;
  fundo_id?: string | null;
}) {
  if (body.pessoa_id && !(await repository.personExists(body.pessoa_id))) {
    throw fail(400, 'PESSOA_NAO_ENCONTRADA', 'A pessoa não existe no Cadastro.');
  }
  if (body.parte_id && !(await repository.partyExists(body.parte_id))) {
    throw fail(400, 'RELACAO_NAO_ENCONTRADA', 'A relação não existe no cadastro de investidores.');
  }
  if (body.fundo_id && !(await repository.fundExists(body.fundo_id))) {
    throw fail(400, 'FUNDO_NAO_ENCONTRADO', 'O fundo não existe no Cadastro.');
  }
}

/** O que a oportunidade já tem para os requisitos e critérios de etapa. */
function gateFacts(
  row: NonNullable<Awaited<ReturnType<typeof repository.findOpportunity>>>,
): GateFacts {
  const viability = row.viabilities[0];
  return {
    documentTypes: row.documents.filter((d) => !d.withdrawnAt).map((d) => d.type),
    verdict: viability?.verdict ?? null,
    approvals: row.approvals.map((a) => `${a.stage}:${a.approvalKey}`),
    checked: row.checklistItems.map((c) => `${c.stage}:${c.itemKey}`),
  };
}
/** A tarefa de Atividades de uma atividade do checklist, com responsável e prazo. */
function activityTask(
  activity: { id: string; title: string; phase: string; stage: string },
  structuring: { id: string; name: string; area: string; fundId: string | null },
  ownerId: string,
  dueDate: string,
): WorkItemDraft {
  return {
    origin: repository.STRUCTURING_ORIGIN,
    kind: 'atividade_estruturacao',
    title: activity.title,
    description: `${structuring.name} · ${activity.phase} › ${activity.stage}`,
    areaSlug: null,
    assigneeId: ownerId,
    priority: 'MEDIUM',
    dueDate,
    subjectType: 'fundo_em_estruturacao',
    subjectId: structuring.id,
    subjectLabel: structuring.name,
    fundId: structuring.fundId,
    details: {
      atividade_id: activity.id,
      fase: activity.phase,
      etapa: activity.stage,
      rota: isFundArea(structuring.area) ? FUND_AREA_ROUTES[structuring.area] : null,
    },
    sourceRef: { estruturacao_id: structuring.id, atividade_id: activity.id },
    dedupeKey: repository.activityTaskKey(activity.id),
  };
}

/** O item de Atividades que entrega a oportunidade de fundo a uma fila (quem puxa responde por ela). */
function opportunityQueueItem(
  opportunity: {
    id: string;
    title: string;
    area: FundArea;
    clientName: string;
    product: string | null;
    fundId: string | null;
    dueDate: string | null;
  },
  queue: string | null,
  /** Na atribuição: a pessoa que já é dona do item, a etapa em que está e o recado de quem atribuiu. */
  handover?: { assigneeId: string | null; stageLabel: string; note: string | null },
): WorkItemDraft {
  return {
    origin: repository.OPPORTUNITY_ORIGIN,
    kind: 'oportunidade_de_fundo',
    title: `Oportunidade de fundo: ${opportunity.title}`,
    description: [
      opportunity.clientName,
      opportunity.product,
      handover ? `Etapa: ${handover.stageLabel}` : null,
      handover?.note,
    ]
      .filter(Boolean)
      .join(' · '),
    areaSlug: queue,
    assigneeId: handover?.assigneeId ?? null,
    priority: 'MEDIUM',
    dueDate: opportunity.dueDate,
    subjectType: 'oportunidade',
    subjectId: opportunity.id,
    subjectLabel: opportunity.title,
    fundId: opportunity.fundId,
    details: { oportunidade_id: opportunity.id, rota: FUND_AREA_ROUTES[opportunity.area] },
    sourceRef: { oportunidade_id: opportunity.id },
    dedupeKey: repository.opportunityQueueKey(opportunity.id),
  };
}

function checkFile(file: { bytes: Buffer; name: string; type: string } | null) {
  if (!file) throw fail(400, 'DOCUMENTO_VAZIO', 'Anexe o arquivo do documento.');
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    throw fail(
      400,
      'FORMATO_NAO_ACEITO',
      'Formato não aceito: anexe PDF, imagem, Word, Excel ou PowerPoint.',
    );
  }
  return file;
}

export const pipelineService = {
  /** As opções dos formulários; os fundos são só os das gestoras da pessoa (escopo por gestora). */
  options: (scope: ManagerScope) => repository.options(scope),
  searchPeople: (term: string) => repository.searchPeople(term),

  /* ----------------------------------- oportunidades ----------------------------------- */

  /** O funil da pessoa: a oportunidade sem fundo é de todos; com fundo, só das gestoras dela. */
  async opportunities(area: Area, scope: ManagerScope) {
    const rows = await repository.listOpportunities(area, scope);
    const summary = funnelSummary(
      pipelineOf(area),
      rows.map((r) => ({
        stage: r.stage,
        expectedAmount: repository.toNumber(r.expectedAmount),
        probabilityPct: r.probabilityPct,
      })),
    );
    const names = await repository.names({
      people: rows.flatMap((r) => (r.personId ? [r.personId] : [])),
      parties: rows.flatMap((r) => (r.partyId ? [r.partyId] : [])),
      funds: rows.flatMap((r) => (r.fundId ? [r.fundId] : [])),
      users: rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])),
    });
    const owners = await repository.queueOwners(
      rows.filter((r) => r.ownerAreaSlug).map((r) => r.id),
    );
    return { rows, summary, names, owners };
  },

  /** Como o funil anda: tempo por etapa, taxa de sucesso e motivos de perda. */
  async reading(area: Area, scope: ManagerScope) {
    const { events, closed } = await repository.funnelHistory(area, scope);
    return funnelReading(pipelineOf(area), events, closed);
  },

  async opportunity(id: string) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    const people = await repository.peopleWithDocument([
      ...(row.personId ? [row.personId] : []),
      ...row.participants.map((p) => p.personId),
    ]);
    const names = await repository.names({
      parties: row.partyId ? [row.partyId] : [],
      funds: row.fundId ? [row.fundId] : [],
      users: [
        ...(row.ownerId ? [row.ownerId] : []),
        ...row.stageEvents.flatMap((e) => (e.by ? [e.by] : [])),
        ...row.viabilities.flatMap((v) => (v.createdBy ? [v.createdBy] : [])),
        ...row.documents.flatMap((d) => [d.createdBy, d.withdrawnBy].filter((x) => x !== null)),
        ...row.approvals.flatMap((a) => [a.approverId, a.createdBy].filter((x) => x !== null)),
        ...row.checklistItems.flatMap((c) => (c.doneBy ? [c.doneBy] : [])),
      ],
    });
    const pipeline = pipelineOf(row.area);
    const facts = gateFacts(row);
    const criteria = pipeline.stages.map((s) => ({
      stage: s.id,
      items: stageCriteria(pipeline, row.stage, s.id, facts),
    }));
    const requirements = pipeline.stages.flatMap((s) => {
      const r = stageRequirements(pipeline, s.id, facts);
      return r ? [r] : [];
    });
    const owners = await repository.queueOwners(row.ownerAreaSlug ? [row.id] : []);
    const requests = await repository.pendingStageRequests(id);
    const assignees = await repository.names({
      users: requests.flatMap((r) => (r.assignedTo ? [r.assignedTo] : [])),
    });
    for (const [userId, name] of assignees.users) names.users.set(userId, name);
    return {
      row,
      names,
      people,
      criteria,
      requirements,
      requests,
      owner: owners.get(row.id) ?? null,
    };
  },

  /**
   * Cria a oportunidade. No funil de fundos (7/12/2026) o cliente ou parceiro é um texto
   * obrigatório e o responsável é quem cria ou uma fila, que ganha um item em Atividades.
   */
  async createOpportunity(body: CreateOpportunityBody, by: string | null) {
    await checkRefs(body);
    const base = {
      area: body.area,
      title: body.titulo,
      fundId: body.fundo_id ?? null,
      product: body.produto ?? null,
      expectedAmount: body.valor_esperado ?? null,
      probabilityPct: body.probabilidade_pct ?? null,
      expectedCloseDate: body.previsao_fechamento ? day(body.previsao_fechamento) : null,
      notes: body.observacoes ?? null,
      createdBy: by,
    };
    const stage = pipelineOf(body.area).stages[0].id;
    if (!isFundArea(body.area)) {
      if (body.responsavel_fila) {
        throw fail(400, 'FILA_SO_DE_FUNDOS', 'A fila como responsável é do funil de fundos.');
      }
      // O negócio é de uma relação do cadastro de Relações com Investidores (9/12/2026).
      if (!body.parte_id) {
        throw fail(400, 'RELACAO_OBRIGATORIA', 'Escolha o investidor ou parceiro do negócio.');
      }
      return repository.createOpportunity(
        {
          ...base,
          personId: body.pessoa_id ?? null,
          partyId: body.parte_id,
          ownerId: body.responsavel_id ?? by,
        },
        stage,
      );
    }
    const clientProblem = clientNameProblem(body.cliente);
    if (clientProblem) throw fail(400, clientProblem.code, clientProblem.message);
    const owner = planFundOwner({
      queue: body.responsavel_fila ?? null,
      ownerId: body.responsavel_id ?? null,
      actorId: by,
    });
    if (!owner.ok) throw fail(400, owner.code, owner.message);
    const clientName = (body.cliente as string).trim();
    return repository.createOpportunity(
      { ...base, clientName, ownerId: owner.ownerId, ownerAreaSlug: owner.queue },
      stage,
      owner.queue
        ? (id) =>
            opportunityQueueItem(
              {
                id,
                title: body.titulo,
                area: body.area as FundArea,
                clientName,
                product: base.product,
                fundId: base.fundId,
                dueDate: body.previsao_fechamento ?? null,
              },
              owner.queue as string,
            )
        : undefined,
    );
  },

  async updateOpportunity(id: string, body: UpdateOpportunityBody) {
    if (!(await repository.findOpportunity(id))) throw notFoundOpportunity();
    await checkRefs(body);
    await repository.updateOpportunity(id, {
      ...(body.titulo !== undefined ? { title: body.titulo } : {}),
      ...(body.pessoa_id !== undefined ? { personId: body.pessoa_id } : {}),
      // A relação do funil de investidores não se limpa: o negócio sempre tem uma.
      ...(body.parte_id ? { partyId: body.parte_id } : {}),
      ...(body.cliente !== undefined ? { clientName: body.cliente } : {}),
      ...(body.fundo_id !== undefined ? { fundId: body.fundo_id } : {}),
      ...(body.produto !== undefined ? { product: body.produto } : {}),
      ...(body.valor_esperado !== undefined ? { expectedAmount: body.valor_esperado } : {}),
      ...(body.probabilidade_pct !== undefined ? { probabilityPct: body.probabilidade_pct } : {}),
      ...(body.previsao_fechamento !== undefined
        ? { expectedCloseDate: body.previsao_fechamento ? day(body.previsao_fechamento) : null }
        : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  /**
   * Atribui a oportunidade de fundo a outra pessoa ou fila (7/12/2026), porque cada etapa pode
   * ser de uma área. A atividade do responsável anterior é cancelada, com o motivo, e abre-se a do
   * novo: nas tarefas da pessoa ou na fila da área, para alguém puxar.
   */
  async assignOpportunity(id: string, body: AssignBody, by: string | null, now = new Date()) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    if (!isFundArea(row.area)) {
      throw fail(400, 'SEM_ATRIBUICAO', 'A atribuição de responsável é do funil de fundos.');
    }
    if (row.closedAt) {
      throw fail(409, 'OPORTUNIDADE_ENCERRADA', 'A oportunidade está encerrada.');
    }
    const owners = await repository.queueOwners([row.id]);
    const pulledBy = owners.get(row.id)?.assignee?.id ?? null;
    const plan = planAssign({
      queue: body.responsavel_fila ?? null,
      userId: body.responsavel_id ?? null,
      current: { ownerId: row.ownerId, queue: row.ownerAreaSlug, pulledBy },
    });
    if (!plan.ok)
      throw fail(plan.code === 'MESMO_RESPONSAVEL' ? 409 : 400, plan.code, plan.message);
    if (plan.ownerId && !(await repository.userExists(plan.ownerId))) {
      throw fail(400, 'RESPONSAVEL_NAO_ENCONTRADO', 'O novo responsável não existe.');
    }
    const names = await repository.names({
      users: [plan.ownerId, row.ownerId, pulledBy, by].filter((x): x is string => Boolean(x)),
    });
    const from = row.ownerId
      ? (names.users.get(row.ownerId) ?? 'o responsável anterior')
      : pulledBy
        ? (names.users.get(pulledBy) ?? 'o responsável anterior')
        : row.ownerAreaSlug
          ? `a fila ${areaLabel(row.ownerAreaSlug)}`
          : 'o responsável anterior';
    const to = plan.ownerId
      ? (names.users.get(plan.ownerId) ?? 'o novo responsável')
      : `a fila ${areaLabel(plan.queue as string)}`;
    const who = by ? (names.users.get(by) ?? 'alguém') : 'o sistema';
    await repository.assignOpportunity({
      id,
      ownerId: plan.ownerId,
      queue: plan.queue,
      comment: `Atribuída de ${from} para ${to} por ${who}.`,
      item: opportunityQueueItem(
        {
          id,
          title: row.title,
          area: row.area as FundArea,
          clientName: row.clientName ?? '',
          product: row.product,
          fundId: row.fundId,
          dueDate: row.expectedCloseDate ? row.expectedCloseDate.toISOString().slice(0, 10) : null,
        },
        plan.queue,
        {
          assigneeId: plan.ownerId,
          stageLabel:
            pipelineOf(row.area).stages.find((s) => s.id === row.stage)?.label ?? row.stage,
          note: body.nota ?? null,
        },
      ),
      by,
      now,
    });
  },

  /**
   * Exclui a oportunidade duplicada ou lançada por engano (9/12/2026). Exclusão lógica: ela sai das
   * listas e do funil, e o que estava aberto por causa dela (fila, estruturação, aprovações) é
   * cancelado, com o motivo. O que já virou fundo no Cadastro não é tocado.
   */
  async deleteOpportunity(id: string, body: DeleteBody, by: string | null, now = new Date()) {
    if (!(await repository.findOpportunity(id))) throw notFoundOpportunity();
    await repository.deleteOpportunity({ id, reason: body.motivo, by, now });
  },

  async moveOpportunity(id: string, body: MoveStageBody, by: string | null, now = new Date()) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    const pipeline = pipelineOf(row.area);
    const plan = planStageChange(pipeline, row.stage, body.etapa, body.motivo, now);
    if (!plan.ok) throw fail(plan.code === 'MESMA_ETAPA' ? 409 : 400, plan.code, plan.message);
    const missing = missingCriteria(stageCriteria(pipeline, row.stage, body.etapa, gateFacts(row)));
    if (missing) throw fail(400, 'CRITERIO_PENDENTE', missing);
    const structuringMove = planStructuringMove(pipeline, row.stage, body.etapa);
    await repository.moveOpportunity({
      id,
      from: row.stage,
      to: body.etapa,
      closedAt: plan.closedAt,
      lostReason: plan.lostReason,
      note: body.nota ?? null,

      structuring:
        structuringMove?.kind === 'enter'
          ? {
              kind: 'enter',
              data: {
                area: row.area,
                name: row.title,
                fundType: row.product ?? 'Outro',
                targetAmount: row.expectedAmount,
                ownerId: row.ownerId ?? by,
                createdBy: by,
              },
              activities: structuringActivities(),
              reopenTasks: (structuring, activities) =>
                activities.map((a) => activityTask(a, structuring, a.ownerId, a.dueDate)),
            }
          : structuringMove?.kind === 'leave'
            ? {
                kind: 'leave',
                status: structuringMove.status,
                comment:
                  structuringMove.status === 'concluido'
                    ? 'A estruturação foi concluída.'
                    : 'A oportunidade saiu da etapa de estruturação.',
              }
            : undefined,
      by,
      now,
    });
  },

  /**
   * Pede a aprovação de uma etapa do funil de fundos a um usuário (7/12/2026): abre um pedido em
   * Atividades › Aprovações, só dele. Quem pede pode ser a própria pessoa escolhida; cada
   * aprovação vale uma vez por etapa (para trocar, revoga) e só há um pedido aberto por aprovação.
   */
  async requestApproval(id: string, body: ApprovalBody, by: string | null) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    if (!isFundArea(row.area)) {
      throw fail(400, 'SEM_APROVACAO', 'As aprovações de etapa são do funil de fundos.');
    }
    const label = approvalLabel(body.etapa, body.aprovacao);
    if (!label) throw fail(400, 'APROVACAO_INVALIDA', 'Esta aprovação não é desta etapa.');
    if (row.approvals.some((a) => a.stage === body.etapa && a.approvalKey === body.aprovacao)) {
      throw fail(409, 'JA_APROVADA', 'Esta aprovação já foi registrada.');
    }
    if (!by) throw fail(401, 'UNAUTHENTICATED', 'Não autenticado');
    if (!(await repository.userExists(body.aprovador_id))) {
      throw fail(400, 'APROVADOR_NAO_ENCONTRADO', 'O aprovador não existe.');
    }
    return openApprovalRequest({
      kind: repository.STAGE_APPROVAL_KIND,
      subjectType: 'oportunidade',
      subjectId: id,
      subjectLabel: `${row.title} · ${label}`,
      fundId: row.fundId,
      payload: {
        etapa: body.etapa,
        aprovacao: body.aprovacao,
        area: row.area,
        nota: body.nota ?? null,
      },
      before: null,
      after: null,
      reason: body.nota?.trim() || label,
      requestedBy: by,
      assignedTo: body.aprovador_id,
      openKey: `oportunidade:${id}:${body.etapa}:${body.aprovacao}`,
    });
  },

  /**
   * Executa o pedido aprovado em Atividades: grava a aprovação da etapa em nome de quem aprovou e,
   * se com ela todas as aprovações da etapa estão dadas, avança a oportunidade para a próxima
   * etapa (desde que o resto do que a etapa pede esteja cumprido; senão, fica onde está e diz o
   * que falta). A aprovação vale mesmo que a oportunidade já tenha saído da etapa.
   */
  async completeStageApproval(
    params: {
      opportunityId: string;
      stage: string;
      approvalKey: string;
      approverId: string;
      note: string | null;
    },
    now = new Date(),
  ) {
    const row = await repository.findOpportunity(params.opportunityId);
    if (!row) throw notFoundOpportunity();
    if (!approvalLabel(params.stage, params.approvalKey)) {
      throw fail(400, 'APROVACAO_INVALIDA', 'Esta aprovação não é desta etapa.');
    }
    const given = row.approvals.some(
      (a) => a.stage === params.stage && a.approvalKey === params.approvalKey,
    );
    if (!given) {
      await repository.createApproval({
        opportunityId: params.opportunityId,
        stage: params.stage,
        approvalKey: params.approvalKey,
        approverId: params.approverId,
        decidedOn: day(dayInSaoPaulo(now)),
        note: params.note,
        createdBy: params.approverId,
      });
    }
    const fresh = await repository.findOpportunity(params.opportunityId);
    if (!fresh) throw notFoundOpportunity();
    const plan = planAdvanceAfterApproval(
      pipelineOf(fresh.area),
      fresh.stage,
      params.stage,
      gateFacts(fresh),
    );
    if (!plan.advance) {
      return { aprovada: true, avancou_para: null, pendencia: plan.reason };
    }
    await pipelineService.moveOpportunity(
      params.opportunityId,
      { etapa: plan.to, nota: 'Todas as aprovações da etapa foram dadas.' },
      params.approverId,
      now,
    );
    return { aprovada: true, avancou_para: plan.to, pendencia: null };
  },

  async revokeApproval(approvalId: string, reason: string, by: string | null, now = new Date()) {
    const approval = await repository.findApproval(approvalId);
    if (!approval) throw fail(404, 'APROVACAO_NAO_ENCONTRADA', 'Aprovação não encontrada.');
    if (approval.revokedAt) {
      throw fail(409, 'APROVACAO_JA_REVOGADA', 'Esta aprovação já foi revogada.');
    }
    await repository.revokeApproval(approvalId, by, reason, now);
  },

  /** Marca ou desmarca um item do checklist da etapa (registro; não bloqueia a mudança de etapa). */
  async setChecklist(id: string, body: ChecklistBody, by: string | null, now = new Date()) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    if (!isFundArea(row.area) || !isChecklistItemOf(body.etapa, body.item)) {
      throw fail(400, 'ITEM_INVALIDO', 'Este item não é do checklist desta etapa.');
    }
    await repository.setChecklistItem({
      opportunityId: id,
      stage: body.etapa,
      itemKey: body.item,
      done: body.feito,
      by,
      now,
    });
  },
  /** Registra a viabilidade (um acréscimo; a vigente é a mais recente). */
  async addViability(id: string, body: ViabilityBody, by: string | null) {
    const row = await repository.findOpportunity(id);
    if (!row) throw notFoundOpportunity();
    if (!isFundArea(row.area)) {
      throw fail(400, 'SEM_VIABILIDADE', 'A viabilidade é do funil de fundos.');
    }
    if (body.estudo_id) {
      const study = row.documents.find((d) => d.id === body.estudo_id && !d.withdrawnAt);
      if (!study) {
        throw fail(400, 'ESTUDO_INVALIDO', 'O estudo precisa ser um documento desta oportunidade.');
      }
    }
    return repository.createViability({
      opportunityId: id,
      targetAmount: body.valor_alvo ?? null,
      expectedReturn: body.retorno_esperado ?? null,
      returnBasis: body.base_retorno ?? null,
      managementFee: body.taxa_gestao ?? null,
      termMonths: body.prazo_meses ?? null,
      verdict: body.parecer,
      rationale: body.justificativa,
      studyDocumentId: body.estudo_id ?? null,
      targetAudience: body.publico_alvo?.trim() || null,
      administrationFee: body.taxa_administracao ?? null,
      performanceFee: body.taxa_performance ?? null,
      subordinationPct: body.subordinacao_pct ?? null,
      minimumRaise: body.captacao_minima ?? null,
      liquidity: body.liquidez?.trim() || null,
      collateral: body.lastro_garantias?.trim() || null,
      classes: {
        create: (body.classes ?? []).map((c, index) => ({
          position: index + 1,
          name: c.nome,
          classType: c.tipo,
          targetAmount: c.valor_alvo ?? null,
          expectedReturn: c.retorno_esperado ?? null,
          returnBasis: c.base_retorno?.trim() || null,
        })),
      },
      createdBy: by,
    });
  },

  /* --------------------------------- documentos e participantes --------------------------------- */

  /** Documento da oportunidade, do fundo em estruturação ou do ativo em análise (Novos Ativos). */
  async addDocument(
    owner: { kind: 'oportunidade' | 'estruturacao' | 'ativo'; id: string },
    body: DocumentBody,
    rawFile: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
  ) {
    if (owner.kind === 'oportunidade' && !(await repository.findOpportunity(owner.id))) {
      throw notFoundOpportunity();
    }
    if (owner.kind === 'estruturacao' && !(await repository.findStructuring(owner.id))) {
      throw notFoundStructuring();
    }
    if (owner.kind === 'ativo' && !(await prospects.findProspect(owner.id))) {
      throw fail(404, 'ATIVO_NAO_ENCONTRADO', 'Ativo em análise não encontrado.');
    }
    const file = checkFile(rawFile);
    const sha = sha256Hex(file.bytes);
    await rawFileStore.put({
      key: rawFileKey('documentos', sha),
      bytes: file.bytes,
      contentType: file.type,
    });
    return repository.createDocument({
      opportunityId: owner.kind === 'oportunidade' ? owner.id : null,
      structuringFundId: owner.kind === 'estruturacao' ? owner.id : null,
      assetProspectId: owner.kind === 'ativo' ? owner.id : null,
      type: body.tipo,
      title: body.titulo,
      fileName: file.name,
      fileSha256: sha,
      fileSize: file.bytes.length,
      fileType: file.type,
      createdBy: by,
    });
  },

  async documentFile(id: string) {
    const d = await repository.findDocument(id);
    if (!d || d.withdrawnAt) {
      throw fail(404, 'DOCUMENTO_NAO_ENCONTRADO', 'Documento não encontrado.');
    }
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return { bytes, name: d.fileName, type: d.fileType };
  },

  async withdrawDocument(id: string, reason: string, by: string | null, now = new Date()) {
    const d = await repository.findDocument(id);
    if (!d) throw fail(404, 'DOCUMENTO_NAO_ENCONTRADO', 'Documento não encontrado.');
    if (d.withdrawnAt) throw fail(409, 'DOCUMENTO_RETIRADO', 'O documento já foi retirado.');
    await repository.withdrawDocument(id, by, reason, now);
  },

  async addParticipant(
    owner: { kind: 'oportunidade' | 'estruturacao'; id: string },
    body: ParticipantBody,
    by: string | null,
  ) {
    if (owner.kind === 'oportunidade') {
      const row = await repository.findOpportunity(owner.id);
      if (!row) throw notFoundOpportunity();
      if (!isFundArea(row.area)) {
        throw fail(400, 'SEM_PARTICIPANTES', 'Participantes são do fundo em desenho.');
      }
    } else if (!(await repository.findStructuring(owner.id))) {
      throw notFoundStructuring();
    }
    await checkRefs({ pessoa_id: body.pessoa_id });
    return repository.createParticipant({
      opportunityId: owner.kind === 'oportunidade' ? owner.id : null,
      structuringFundId: owner.kind === 'estruturacao' ? owner.id : null,
      role: body.papel,
      personId: body.pessoa_id,
      notes: body.observacoes ?? null,
      addedBy: by,
    });
  },

  async removeParticipant(id: string, by: string | null, now = new Date()) {
    const p = await repository.findParticipant(id);
    if (!p || p.removedAt) {
      throw fail(404, 'PARTICIPANTE_NAO_ENCONTRADO', 'Participante não encontrado.');
    }
    await repository.removeParticipant(id, by, now);
  },

  /* ----------------------------------- estruturação ----------------------------------- */

  async structuringList(area: Area, scope: ManagerScope, now = new Date()) {
    const rows = await repository.listStructuring(area, scope);
    const names = await repository.names({
      users: rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])),
      funds: rows.flatMap((r) => (r.fundId ? [r.fundId] : [])),
    });
    const today = dayInSaoPaulo(now);
    return {
      rows: rows.map((r) => ({
        ...r,
        progress: structuringProgress(r.activities),
        overdue:
          r.status === 'em_andamento'
            ? overdueActivities(
                r.activities.map((a) => ({
                  status: a.status,
                  dueDate: repository.toDay(a.dueDate),
                })),
                today,
              )
            : 0,
      })),
      names,
    };
  },

  async structuring(id: string, now = new Date()) {
    const row = await repository.findStructuring(id);
    if (!row) throw notFoundStructuring();
    const participants = [...(row.opportunity?.participants ?? []), ...row.participants];
    const documents = [...(row.opportunity?.documents ?? []), ...row.documents];
    const [names, people] = await Promise.all([
      repository.names({
        users: [
          ...(row.ownerId ? [row.ownerId] : []),
          ...row.activities.flatMap((a) =>
            [a.ownerId, a.completedBy].filter((x): x is string => !!x),
          ),
          ...documents.flatMap((d) => [d.createdBy, d.withdrawnBy].filter((x) => x !== null)),
        ],
        funds: row.fundId ? [row.fundId] : [],
      }),
      repository.peopleWithDocument(participants.map((p) => p.personId)),
    ]);
    return {
      row,
      participants,
      documents,
      progress: structuringProgress(row.activities),
      today: dayInSaoPaulo(now),
      names,
      people,
    };
  },

  /** O fundo do Cadastro, o montante-alvo e o responsável. A situação segue a etapa da oportunidade. */
  async updateStructuring(id: string, body: UpdateStructuringBody) {
    if (!(await repository.findStructuring(id))) throw notFoundStructuring();
    await checkRefs({ fundo_id: body.fundo_id });
    await repository.saveStructuring(id, {
      ...(body.fundo_id !== undefined ? { fundId: body.fundo_id } : {}),
      ...(body.montante_alvo !== undefined ? { targetAmount: body.montante_alvo } : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
    });
  },
  /**
   * Concluir, reabrir, dar responsável e prazo. Com responsável e prazo, a atividade vira tarefa
   * de quem a recebeu em Atividades › Minhas Tarefas; a tarefa anda junto com a atividade.
   */
  async updateActivity(id: string, body: UpdateActivityBody, by: string | null, now = new Date()) {
    const activity = await repository.findActivity(id);
    if (!activity) throw fail(404, 'ATIVIDADE_NAO_ENCONTRADA', 'Atividade não encontrada.');
    if (activity.structuringFund.status !== 'em_andamento') {
      throw fail(409, 'ESTRUTURACAO_ENCERRADA', 'A estruturação está encerrada.');
    }
    if (body.responsavel_id && !(await repository.userExists(body.responsavel_id))) {
      throw fail(400, 'RESPONSAVEL_INVALIDO', 'O responsável não está no cadastro de usuários.');
    }
    const before = {
      status: activity.status,
      ownerId: activity.ownerId,
      dueDate: repository.toDay(activity.dueDate),
    };
    const after = {
      status: body.situacao ?? before.status,
      ownerId: body.responsavel_id !== undefined ? body.responsavel_id : before.ownerId,
      dueDate: body.prazo !== undefined ? body.prazo : before.dueDate,
    };
    const plan = planActivityTask(before, after);
    await repository.saveActivity({
      id,
      data: {
        ...(body.situacao !== undefined
          ? {
              status: body.situacao,
              completedAt: body.situacao === 'concluida' ? now : null,
              completedBy: body.situacao === 'concluida' ? by : null,
            }
          : {}),
        ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
        ...(body.prazo !== undefined ? { dueDate: body.prazo ? day(body.prazo) : null } : {}),
      },
      task: {
        ...(plan.close ? { close: plan.close } : {}),
        ...(plan.open && after.ownerId && after.dueDate
          ? {
              open: activityTask(activity, activity.structuringFund, after.ownerId, after.dueDate),
            }
          : {}),
      },
      by,
      now,
    });
  },

  /** O fundo criado no Cadastro a partir da estruturação liga-se a ela (evento do Cadastro). */
  linkFund: (structuringId: string, fundId: string) =>
    repository.linkStructuringFund(structuringId, fundId),

  /* --------------------------------- operacionalizados --------------------------------- */

  async operational(area: Area, scope: ManagerScope) {
    const rows = await repository.listOperational(area, scope);
    const fundIds = rows.map((r) => r.fundId);
    const [names, pl, targets] = await Promise.all([
      repository.names({
        funds: fundIds,
        users: rows.flatMap((r) => (r.markedBy ? [r.markedBy] : [])),
      }),
      repository.latestNetAssets(fundIds),
      repository.listTargets(scope),
    ]);
    // A meta de captação do fundo inteiro (a de subclasse fica na API), contra o PL de hoje.
    const items = rows.map((r) => {
      const fundPl = pl.byFund.get(r.fundId) ?? null;
      const target = targets.find((t) => t.fundId === r.fundId && t.classId === null);
      const amount = target ? Number(target.targetAmount.toString()) : null;
      return {
        ...r,
        pl: fundPl,
        target: target
          ? {
              id: target.id,
              amount: amount as number,
              dueDate: target.dueDate,
              ...targetCoverage(amount as number, fundPl?.netAssets ?? null),
            }
          : null,
      };
    });
    return {
      items,
      names,
      totals: sumOperationalPl(items.map((i) => ({ netAssets: i.pl?.netAssets ?? null }))),
    };
  },

  async markOperational(body: MarkOperationalBody, by: string | null) {
    await checkRefs({ fundo_id: body.fundo_id });
    if (await repository.findOpenOperational(body.area, body.fundo_id)) {
      throw fail(409, 'JA_OPERACIONALIZADO', 'O fundo já está marcado nesta área.');
    }
    return repository.createOperational({
      area: body.area,
      fundId: body.fundo_id,
      notes: body.observacoes ?? null,
      markedBy: by,
    });
  },

  async unmarkOperational(id: string, by: string | null, now = new Date()) {
    const row = await repository.findOperational(id);
    if (!row || row.unmarkedAt) {
      throw fail(404, 'OPERACIONALIZADO_NAO_ENCONTRADO', 'Marcação não encontrada.');
    }
    await repository.unmarkOperational(id, by, now);
  },

  /* -------------------------------------- metas -------------------------------------- */

  async targets(scope: ManagerScope) {
    const rows = await repository.listTargets(scope);
    const fundIds = [...new Set(rows.map((r) => r.fundId))];
    const [names, pl] = await Promise.all([
      repository.names({
        funds: fundIds,
        classes: rows.flatMap((r) => (r.classId ? [r.classId] : [])),
      }),
      repository.latestNetAssets(fundIds),
    ]);
    return {
      names,
      items: rows.map((r) => {
        const target = Number(r.targetAmount.toString());
        const fundPl = pl.byFund.get(r.fundId) ?? null;
        const netAssets = r.classId
          ? (pl.byClass.get(r.classId) ?? null)
          : (fundPl?.netAssets ?? null);
        return {
          ...r,
          target,
          netAssets,
          plDate: fundPl?.date ?? null,
          ...targetCoverage(target, netAssets),
        };
      }),
    };
  },

  async createTarget(body: CreateTargetBody, by: string | null) {
    await checkRefs({ fundo_id: body.fundo_id });
    if (body.classe_id && !(await repository.classOfFund(body.classe_id, body.fundo_id))) {
      throw fail(400, 'CLASSE_DE_OUTRO_FUNDO', 'A subclasse não é deste fundo.');
    }
    return repository.createTarget({
      fundId: body.fundo_id,
      classId: body.classe_id ?? null,
      targetAmount: body.meta,
      dueDate: body.prazo ? day(body.prazo) : null,
      notes: body.observacoes ?? null,
      createdBy: by,
    });
  },

  async endTarget(id: string, by: string | null, now = new Date()) {
    const row = await repository.findTarget(id);
    if (!row || row.endedAt) throw fail(404, 'META_NAO_ENCONTRADA', 'Meta não encontrada.');
    await repository.endTarget(id, by, now);
  },
};
