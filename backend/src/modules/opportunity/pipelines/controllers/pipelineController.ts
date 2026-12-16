import type { RequestHandler } from 'express';

import { areaLabel, WORK_AREAS } from '@shared/domain/areas';

import { getManagerScope } from '../../../../api/middlewares';
import {
  toDay,
  toNumber,
  type DocumentRow,
  type ParticipantRow,
} from '../repositories/pipelineRepository';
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
import { pipelineService } from '../services/pipelineService';
import {
  AREA_LABELS,
  AREAS,
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  FUND_QUEUES,
  PARTICIPANT_ROLE_LABELS,
  PARTICIPANT_ROLES,
  PIPELINES,
  stageLabel,
  VERDICT_LABELS,
  VERDICTS,
  VIABILITY_CLASS_TYPE_LABELS,
  VIABILITY_CLASS_TYPES,
  type Area,
  type DocumentType,
  type ParticipantRole,
  type Verdict,
  type ViabilityClassType,
} from '../utils/pipelineRules';

type Req = Parameters<RequestHandler>[0];
const actor = (req: Req) => req.auth?.userId ?? null;
const areaOf = (req: Req) => (req.query as unknown as { area: Area }).area;

/** Envolve o handler: erro vai para o middleware de erro. */
const handle =
  (fn: (req: Req, res: Parameters<RequestHandler>[1]) => Promise<void> | void): RequestHandler =>
  async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

export const fileOf = (req: Req) =>
  req.file
    ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
    : null;

type Names = { users: Map<string, string> };
type People = Map<string, { name: string; document: string | null }>;

export const documentOut = (d: DocumentRow, names: Names) => ({
  id: d.id,
  origem: d.opportunityId ? 'oportunidade' : d.assetProspectId ? 'ativo' : 'estruturacao',
  tipo: d.type,
  tipo_nome: DOCUMENT_TYPE_LABELS[d.type as DocumentType] ?? d.type,
  titulo: d.title,
  arquivo: d.fileName,
  tamanho: d.fileSize,
  enviado_por: d.createdBy ? (names.users.get(d.createdBy) ?? null) : null,
  enviado_em: d.createdAt.toISOString(),
  retirado_em: d.withdrawnAt?.toISOString() ?? null,
  retirado_por: d.withdrawnBy ? (names.users.get(d.withdrawnBy) ?? null) : null,
  motivo_retirada: d.withdrawReason,
});

const participantOut = (p: ParticipantRow, people: People) => ({
  id: p.id,
  origem: p.opportunityId ? 'oportunidade' : 'estruturacao',
  papel: p.role,
  papel_nome: PARTICIPANT_ROLE_LABELS[p.role as ParticipantRole] ?? p.role,
  pessoa: {
    id: p.personId,
    nome: people.get(p.personId)?.name ?? null,
    documento: people.get(p.personId)?.document ?? null,
  },
  observacoes: p.notes,
  incluido_em: p.addedAt.toISOString(),
});

export const getOptions = handle(async (req, res) => {
  const o = await pipelineService.options(await getManagerScope(req));
  res.json({
    tipos_documento: DOCUMENT_TYPES.map((id) => ({ id, nome: DOCUMENT_TYPE_LABELS[id] })),
    papeis: PARTICIPANT_ROLES.map((id) => ({ id, nome: PARTICIPANT_ROLE_LABELS[id] })),
    pareceres: VERDICTS.map((id) => ({ id, nome: VERDICT_LABELS[id] })),
    tipos_classe: VIABILITY_CLASS_TYPES.map((id) => ({
      id,
      nome: VIABILITY_CLASS_TYPE_LABELS[id],
    })),
    funis: AREAS.map((area) => ({
      area,
      nome: AREA_LABELS[area],
      etapas: PIPELINES[area].stages.map((s) => ({ id: s.id, nome: s.label })),
      sucesso: PIPELINES[area].won,
      perda: PIPELINES[area].lost,
      aprovacao: PIPELINES[area].approval,
    })),
    /** As filas de Atividades que recebem a oportunidade de fundo (só a Análise). */
    filas: WORK_AREAS.filter((a) => (FUND_QUEUES as readonly string[]).includes(a.slug)).map(
      (a) => ({ id: a.slug, nome: a.label }),
    ),
    /** Para onde se atribui a oportunidade ao longo do funil: a fila de qualquer área. */
    filas_atribuicao: WORK_AREAS.map((a) => ({ id: a.slug, nome: a.label })),
    fundos: o.funds.map((f) => ({
      id: f.fundId,
      nome: f.name,
      classes: o.classes
        .filter((c) => c.fundClass.fundId === f.fundId)
        .map((c) => ({ id: c.classId, nome: c.name })),
    })),
    usuarios: o.users.map((u) => ({ id: u.id, nome: u.name })),
  });
});

export const searchPeople = handle(async (req, res) => {
  const { busca } = req.query as unknown as { busca: string };
  const rows = await pipelineService.searchPeople(busca);
  res.json({
    pessoas: rows.map((p) => ({
      id: p.personId,
      nome: p.name,
      tipo: p.person.kind,
      documento: p.person.document,
    })),
  });
});

/* ------------------------------------- oportunidades ------------------------------------- */

export const listOpportunities = handle(async (req, res) => {
  const area = areaOf(req);
  const { rows, summary, names, owners } = await pipelineService.opportunities(
    area,
    await getManagerScope(req),
  );
  res.json({
    funil: {
      etapas: summary.byStage.map((s) => ({
        id: s.stage,
        nome: stageLabel(area, s.stage),
        quantidade: s.count,
        valor: s.amount,
      })),
      abertas: summary.openCount,
      valor_aberto: summary.openAmount,
      valor_ponderado: summary.weightedAmount,
      abertas_sem_valor: summary.withoutAmount,
    },
    oportunidades: rows.map((r) => ({
      id: r.id,
      titulo: r.title,
      etapa: r.stage,
      etapa_nome: stageLabel(area, r.stage),
      pessoa: r.personId ? { id: r.personId, nome: names.people.get(r.personId) ?? null } : null,
      parte: r.partyId ? { id: r.partyId, nome: names.parties.get(r.partyId) ?? null } : null,
      cliente: r.clientName,
      fundo: r.fundId ? { id: r.fundId, nome: names.funds.get(r.fundId) ?? null } : null,
      produto: r.product,
      valor_esperado: toNumber(r.expectedAmount),
      probabilidade_pct: r.probabilityPct,
      previsao_fechamento: toDay(r.expectedCloseDate),
      responsavel: r.ownerId
        ? (names.users.get(r.ownerId) ?? null)
        : (owners.get(r.id)?.assignee?.name ?? null),
      fila: r.ownerAreaSlug ? areaLabel(r.ownerAreaSlug) : null,
      motivo_perda: r.lostReason,
      atualizada_em: r.updatedAt.toISOString(),
    })),
  });
});

export const getReading = handle(async (req, res) => {
  const area = areaOf(req);
  const r = await pipelineService.reading(area, await getManagerScope(req));
  res.json({
    etapas: r.stages.map((s) => ({
      id: s.stage,
      nome: stageLabel(area, s.stage),
      passagens: s.passages,
      dias_medios: s.averageDays,
      agora: s.current,
    })),
    sucesso: r.won,
    perda: r.lost,
    taxa_sucesso: r.successRate,
    motivos_perda: r.lossReasons.map((m) => ({ motivo: m.reason, quantidade: m.count })),
  });
});

export const getOpportunity = handle(async (req, res) => {
  const { row, names, people, criteria, requirements, requests, owner } =
    await pipelineService.opportunity(req.params.id as string);
  const area = row.area as Area;
  const committee = row.approvals.find((a) => a.stage === 'comite' && a.approvalKey === 'comite');
  const who = (id: string | null) => (id ? (names.users.get(id) ?? null) : null);
  res.json({
    oportunidade: {
      id: row.id,
      area: row.area,
      titulo: row.title,
      etapa: row.stage,
      etapa_nome: stageLabel(area, row.stage),
      pessoa: row.personId
        ? { id: row.personId, nome: people.get(row.personId)?.name ?? null }
        : null,
      parte: row.partyId ? { id: row.partyId, nome: names.parties.get(row.partyId) ?? null } : null,
      cliente: row.clientName,
      viabilidades: row.viabilities.map((v) => ({
        id: v.id,
        valor_alvo: toNumber(v.targetAmount),
        retorno_esperado: toNumber(v.expectedReturn),
        base_retorno: v.returnBasis,
        taxa_gestao: toNumber(v.managementFee),
        prazo_meses: v.termMonths,
        parecer: v.verdict,
        parecer_nome: VERDICT_LABELS[v.verdict as Verdict] ?? v.verdict,
        justificativa: v.rationale,
        estudo_id: v.studyDocumentId,
        publico_alvo: v.targetAudience,
        taxa_administracao: toNumber(v.administrationFee),
        taxa_performance: toNumber(v.performanceFee),
        subordinacao_pct: toNumber(v.subordinationPct),
        captacao_minima: toNumber(v.minimumRaise),
        liquidez: v.liquidity,
        lastro_garantias: v.collateral,
        classes: v.classes.map((c) => ({
          id: c.id,
          nome: c.name,
          tipo: c.classType,
          tipo_nome: VIABILITY_CLASS_TYPE_LABELS[c.classType as ViabilityClassType] ?? c.classType,
          valor_alvo: toNumber(c.targetAmount),
          retorno_esperado: toNumber(c.expectedReturn),
          base_retorno: c.returnBasis,
        })),
        registrada_por: who(v.createdBy),
        registrada_em: v.createdAt.toISOString(),
      })),
      documentos: row.documents.map((d) => documentOut(d, names)),
      participantes: row.participants.map((p) => participantOut(p, people)),
      criterios: criteria.map((c) => ({
        etapa: c.stage,
        itens: c.items.map((i) => ({ id: i.id, nome: i.label, cumprido: i.met })),
      })),
      /** A decisão do Comitê de Produtos (a aprovação da etapa `comite`), se já foi dada. */
      aprovacao: committee
        ? {
            data_comite: toDay(committee.decidedOn),
            aprovado_por: names.users.get(committee.approverId) ?? null,
          }
        : null,
      /** O que cada etapa pede: informações, aprovações (com quem aprovou) e checklist. */
      requisitos: requirements.map((r) => ({
        etapa: r.stage,
        informacoes: r.info.map((i) => ({
          id: i.id,
          nome: i.label,
          cumprido: i.met,
        })),
        aprovacoes: r.approvals.map((a) => {
          const given = row.approvals.find((x) => x.stage === r.stage && x.approvalKey === a.id);
          const pending = requests.find((x) => x.stage === r.stage && x.approvalKey === a.id);
          return {
            id: a.id,
            nome: a.label,
            registro: given
              ? {
                  id: given.id,
                  aprovador: names.users.get(given.approverId) ?? null,
                  data: toDay(given.decidedOn),
                  nota: given.note,
                  registrada_por: who(given.createdBy),
                }
              : null,
            /** O pedido aberto em Atividades › Aprovações, aguardando o designado. */
            pedido: pending
              ? {
                  id: pending.id,
                  aprovador_id: pending.assignedTo,
                  aprovador: pending.assignedTo
                    ? (names.users.get(pending.assignedTo) ?? null)
                    : null,
                  pedido_em: pending.requestedAt.toISOString(),
                }
              : null,
          };
        }),
        checklist: r.checklist.map((c) => {
          const done = row.checklistItems.find((x) => x.stage === r.stage && x.itemKey === c.id);
          return {
            id: c.id,
            nome: c.label,
            feito: c.met,
            feito_por: done ? who(done.doneBy) : null,
            feito_em: done?.doneAt.toISOString() ?? null,
          };
        }),
      })),
      fundo: row.fundId ? { id: row.fundId, nome: names.funds.get(row.fundId) ?? null } : null,
      produto: row.product,
      valor_esperado: toNumber(row.expectedAmount),
      probabilidade_pct: row.probabilityPct,
      previsao_fechamento: toDay(row.expectedCloseDate),
      /** Quem responde: o dono da oportunidade ou, na fila, quem puxou o item (nulo até puxarem). */
      responsavel: row.ownerId
        ? { id: row.ownerId, nome: names.users.get(row.ownerId) ?? null }
        : owner?.assignee
          ? { id: owner.assignee.id, nome: owner.assignee.name }
          : null,
      /** A fila de Atividades que recebeu a oportunidade de fundo, se foi entregue a uma. */
      fila: row.ownerAreaSlug
        ? { id: row.ownerAreaSlug, nome: areaLabel(row.ownerAreaSlug) }
        : null,
      motivo_perda: row.lostReason,
      observacoes: row.notes,
      criada_em: row.createdAt.toISOString(),
      fechada_em: row.closedAt?.toISOString() ?? null,
      estruturacoes: row.structuringFunds.map((s) => ({
        id: s.id,
        nome: s.name,
        situacao: s.status,
      })),
      historico: row.stageEvents.map((e) => ({
        de: e.fromStage,
        de_nome: e.fromStage ? stageLabel(area, e.fromStage) : null,
        para: e.toStage,
        para_nome: stageLabel(area, e.toStage),
        nota: e.note,
        por: e.by ? (names.users.get(e.by) ?? null) : null,
        em: e.at.toISOString(),
      })),
    },
  });
});

export const createOpportunity = handle(async (req, res) => {
  const id = await pipelineService.createOpportunity(req.body as CreateOpportunityBody, actor(req));
  res.status(201).json({ id });
});

export const updateOpportunity = handle(async (req, res) => {
  await pipelineService.updateOpportunity(
    req.params.id as string,
    req.body as UpdateOpportunityBody,
  );
  res.status(204).end();
});

export const deleteOpportunity = handle(async (req, res) => {
  await pipelineService.deleteOpportunity(
    req.params.id as string,
    req.body as DeleteBody,
    actor(req),
  );
  res.status(204).end();
});

export const moveOpportunity = handle(async (req, res) => {
  await pipelineService.moveOpportunity(
    req.params.id as string,
    req.body as MoveStageBody,
    actor(req),
  );
  res.status(204).end();
});

export const requestApproval = handle(async (req, res) => {
  const id = await pipelineService.requestApproval(
    req.params.id as string,
    req.body as ApprovalBody,
    actor(req),
  );
  res.status(201).json({ pedido_id: id });
});

export const assignOpportunity = handle(async (req, res) => {
  await pipelineService.assignOpportunity(
    req.params.id as string,
    req.body as AssignBody,
    actor(req),
  );
  res.status(204).end();
});

export const revokeApproval = handle(async (req, res) => {
  const body = req.body as { motivo: string };
  await pipelineService.revokeApproval(req.params.id as string, body.motivo, actor(req));
  res.status(204).end();
});

export const setChecklist = handle(async (req, res) => {
  await pipelineService.setChecklist(
    req.params.id as string,
    req.body as ChecklistBody,
    actor(req),
  );
  res.status(204).end();
});
export const addViability = handle(async (req, res) => {
  const id = await pipelineService.addViability(
    req.params.id as string,
    req.body as ViabilityBody,
    actor(req),
  );
  res.status(201).json({ id });
});

/* -------------------------------- documentos e participantes -------------------------------- */

export const addOpportunityDocument = handle(async (req, res) => {
  const id = await pipelineService.addDocument(
    { kind: 'oportunidade', id: req.params.id as string },
    req.body as DocumentBody,
    fileOf(req),
    actor(req),
  );
  res.status(201).json({ id });
});

export const addStructuringDocument = handle(async (req, res) => {
  const id = await pipelineService.addDocument(
    { kind: 'estruturacao', id: req.params.id as string },
    req.body as DocumentBody,
    fileOf(req),
    actor(req),
  );
  res.status(201).json({ id });
});

export const getDocumentFile = handle(async (req, res) => {
  const f = await pipelineService.documentFile(req.params.id as string);
  res.setHeader('Content-Type', f.type);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
  );
  res.send(f.bytes);
});

export const withdrawDocument = handle(async (req, res) => {
  await pipelineService.withdrawDocument(
    req.params.id as string,
    (req.body as { motivo: string }).motivo,
    actor(req),
  );
  res.status(204).end();
});

export const addOpportunityParticipant = handle(async (req, res) => {
  const id = await pipelineService.addParticipant(
    { kind: 'oportunidade', id: req.params.id as string },
    req.body as ParticipantBody,
    actor(req),
  );
  res.status(201).json({ id });
});

export const addStructuringParticipant = handle(async (req, res) => {
  const id = await pipelineService.addParticipant(
    { kind: 'estruturacao', id: req.params.id as string },
    req.body as ParticipantBody,
    actor(req),
  );
  res.status(201).json({ id });
});

export const removeParticipant = handle(async (req, res) => {
  await pipelineService.removeParticipant(req.params.id as string, actor(req));
  res.status(204).end();
});

/* ------------------------------------- estruturação ------------------------------------- */

/**
 * Como o fundo saiu da etapa de estruturação, para o histórico da aba: concluído, reprovado\n * (a oportunidade foi reprovada) ou retirado (voltou a uma etapa anterior).
 */
const structuringOutcome = (r: {
  status: string;
  area: string;
  opportunity: { stage: string } | null;
}) => {
  if (r.status === 'concluido') return 'concluida';
  if (r.status !== 'cancelado') return null;
  return r.opportunity?.stage === PIPELINES[r.area as Area].lost ? 'reprovada' : 'retirada';
};

export const listStructuring = handle(async (req, res) => {
  const { rows, names } = await pipelineService.structuringList(
    areaOf(req),
    await getManagerScope(req),
  );
  res.json({
    fundos: rows.map((r) => ({
      id: r.id,
      nome: r.name,
      tipo: r.fundType,
      situacao: r.status,
      desfecho: structuringOutcome(r),
      encerrado_em: r.closedAt?.toISOString() ?? null,
      montante_alvo: toNumber(r.targetAmount),
      responsavel: r.ownerId ? (names.users.get(r.ownerId) ?? null) : null,
      fundo_cadastro: r.fundId ? { id: r.fundId, nome: names.funds.get(r.fundId) ?? null } : null,
      progresso: {
        total: r.progress.total,
        concluidas: r.progress.done,
        pct: r.progress.pct,
        fase_atual: r.progress.currentPhase,
      },
      atrasadas: r.overdue,
      criado_em: r.createdAt.toISOString(),
    })),
  });
});

export const getStructuring = handle(async (req, res) => {
  const { row, progress, names, people, participants, documents, today } =
    await pipelineService.structuring(req.params.id as string);
  const who = (id: string | null) => (id ? (names.users.get(id) ?? null) : null);
  res.json({
    estruturacao: {
      id: row.id,
      area: row.area,
      nome: row.name,
      tipo: row.fundType,
      situacao: row.status,
      montante_alvo: toNumber(row.targetAmount),
      responsavel: row.ownerId ? { id: row.ownerId, nome: who(row.ownerId) } : null,
      oportunidade_id: row.opportunityId,
      oportunidade: row.opportunity
        ? { id: row.opportunity.id, titulo: row.opportunity.title }
        : null,
      documentos: documents.map((d) => documentOut(d, names)),
      participantes: participants.map((p) => participantOut(p, people)),
      hoje: today,
      fundo_cadastro: row.fundId
        ? { id: row.fundId, nome: names.funds.get(row.fundId) ?? null }
        : null,
      progresso: {
        total: progress.total,
        concluidas: progress.done,
        pct: progress.pct,
        fase_atual: progress.currentPhase,
      },
      atividades: row.activities.map((a) => ({
        id: a.id,
        fase_ordem: a.phaseOrder,
        fase: a.phase,
        etapa_ordem: a.stageOrder,
        etapa: a.stage,
        ordem: a.order,
        titulo: a.title,
        situacao: a.status,
        responsavel: a.ownerId ? { id: a.ownerId, nome: who(a.ownerId) } : null,
        prazo: toDay(a.dueDate),
        atrasada:
          a.status !== 'concluida' && a.dueDate !== null && (toDay(a.dueDate) ?? '') < today,
        concluida_em: a.completedAt?.toISOString() ?? null,
        concluida_por: who(a.completedBy),
      })),
    },
  });
});

export const updateStructuring = handle(async (req, res) => {
  await pipelineService.updateStructuring(
    req.params.id as string,
    req.body as UpdateStructuringBody,
  );
  res.status(204).end();
});

export const updateActivity = handle(async (req, res) => {
  await pipelineService.updateActivity(
    req.params.id as string,
    req.body as UpdateActivityBody,
    actor(req),
  );
  res.status(204).end();
});

/* ----------------------------------- operacionalizados ----------------------------------- */

export const listOperational = handle(async (req, res) => {
  const { items, names, totals } = await pipelineService.operational(
    areaOf(req),
    await getManagerScope(req),
  );
  res.json({
    pl_total: totals.total,
    sem_carteira: totals.withoutPortfolio,
    fundos: items.map((i) => ({
      id: i.id,
      fundo_id: i.fundId,
      fundo: names.funds.get(i.fundId) ?? null,
      pl: i.pl?.netAssets ?? null,
      data_carteira: i.pl?.date ?? null,
      observacoes: i.notes,
      marcado_por: i.markedBy ? (names.users.get(i.markedBy) ?? null) : null,
      marcado_em: i.markedAt.toISOString(),
      meta: i.target
        ? {
            id: i.target.id,
            valor: i.target.amount,
            prazo: toDay(i.target.dueDate),
            cobertura: i.target.pct,
            falta: i.target.gap,
          }
        : null,
    })),
  });
});

export const markOperational = handle(async (req, res) => {
  const id = await pipelineService.markOperational(req.body as MarkOperationalBody, actor(req));
  res.status(201).json({ id });
});

export const unmarkOperational = handle(async (req, res) => {
  await pipelineService.unmarkOperational(req.params.id as string, actor(req));
  res.status(204).end();
});

/* ----------------------------------------- metas ----------------------------------------- */

export const listTargets = handle(async (req, res) => {
  const { items, names } = await pipelineService.targets(await getManagerScope(req));
  res.json({
    metas: items.map((t) => ({
      id: t.id,
      fundo_id: t.fundId,
      fundo: names.funds.get(t.fundId) ?? null,
      classe: t.classId ? { id: t.classId, nome: names.classes.get(t.classId) ?? null } : null,
      meta: t.target,
      pl_atual: t.netAssets,
      data_carteira: t.plDate,
      cobertura: t.pct,
      falta: t.gap,
      prazo: toDay(t.dueDate),
      observacoes: t.notes,
    })),
  });
});

export const createTarget = handle(async (req, res) => {
  const id = await pipelineService.createTarget(req.body as CreateTargetBody, actor(req));
  res.status(201).json({ id });
});

export const endTarget = handle(async (req, res) => {
  await pipelineService.endTarget(req.params.id as string, actor(req));
  res.status(204).end();
});
