import type { Request, RequestHandler } from 'express';

import { areaLabel } from '@shared/domain/areas';
import { dayInSaoPaulo, isOverdue } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';
import { ruleOut, type RecurrenceRule } from '@shared/domain/recurrence';
import { reminderSummary, reminderTriggerDay, type ReminderKind } from '@shared/domain/reminders';

import type { QueueItemRow } from '../repositories/queueRepository';
import {
  PRIORITY_FROM_PT,
  type ActionBody,
  type CreateItemBody,
  type CreateReminderBody,
  type ListItemsQuery,
  type SummaryQuery,
  type WithdrawDocumentBody,
} from '../schemas/queueSchemas';
import { queueService, type ScopedActor } from '../services/queueService';
import { PRIORITY_LABELS, QUEUE_STATUS_LABELS } from '../types/queue.types';
import { daysSince, dueBucket, type QueueAction } from '../utils/queueRules';
import { opportunityLink, pendencyLink, relationLink, structuringLink } from '../utils/resolveLink';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Sem o middleware `attachManagerScope`, o escopo é vazio: a pessoa não enxerga gestora nenhuma. */
const scopeOf = (req: Request): ManagerScope =>
  req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] };

const actorOf = (req: Request): ScopedActor => ({
  userId: req.auth?.userId ?? '',
  permissions: req.auth?.permissions ?? [],
  areas: [],
  scope: scopeOf(req),
});

const gestoraOf = (row: QueueItemRow): { cnpj: string; nome: string | null } | null => {
  const version = row.fund?.versions[0];
  return version?.managerCnpj ? { cnpj: version.managerCnpj, nome: version.managerName } : null;
};

const toItem = (row: QueueItemRow, now: Date) => ({
  id: row.id,
  /** O código sistêmico: número sequencial único, que a tela mostra como `#123`. */
  codigo: row.code,
  origem: row.origin,
  tipo: row.kind,
  titulo: row.title,
  descricao: row.description,
  area: row.areaSlug,
  area_nome: row.areaSlug ? areaLabel(row.areaSlug) : null,
  /** Quantos documentos vigentes (não retirados) a tarefa tem. */
  qtd_documentos: row._count.documents,
  responsavel: row.assignee ? { id: row.assignee.id, nome: row.assignee.name } : null,
  situacao: QUEUE_STATUS_LABELS[row.status],
  prioridade: PRIORITY_LABELS[row.priority],
  prazo: day(row.dueDate),
  atrasado:
    ['OPEN', 'IN_PROGRESS', 'WAITING'].includes(row.status) && isOverdue(day(row.dueDate), now),
  faixa_prazo: dueBucket(day(row.dueDate), dayInSaoPaulo(now)),
  na_fila_desde: row.queuedAt?.toISOString() ?? null,
  puxado_em: row.claimedAt?.toISOString() ?? null,
  espera_dias: row.assigneeId ? null : daysSince(row.queuedAt, now),
  assunto: { tipo: row.subjectType, id: row.subjectId, rotulo: row.subjectLabel },
  fundo_id: row.fundId,
  /** A gestora da tarefa é a do fundo; a tarefa sem fundo não tem gestora. */
  gestora: gestoraOf(row),
  detalhes: row.details,
  onde_resolver:
    row.origin === 'esteira' && row.subjectId
      ? `/operacao/trading/operacoes/${row.subjectId}`
      : row.origin === 'agenda' && row.subjectId
        ? `/atividades/agenda?mes=${(day(row.dueDate) ?? '').slice(0, 7)}&ocorrencia=${row.subjectId}`
        : row.origin === 'estruturacao' && row.subjectId
          ? structuringLink(row.details, row.subjectId)
          : row.origin === 'oportunidade' && row.subjectId
            ? opportunityLink(row.details, row.subjectId)
            : row.origin === 'relacionamento'
              ? relationLink(row.details)
              : pendencyLink(row),
  recorrencia: row.recurrence
    ? {
        id: row.recurrence.id,
        regra: ruleOut(row.recurrence.rule as unknown as RecurrenceRule),
        fim: day(row.recurrence.endsOn),
        encerrada: row.recurrence.stoppedAt !== null,
      }
    : null,
  criado_por: row.createdBy,
  criado_em: row.createdAt.toISOString(),
  fechado_em: row.closedAt?.toISOString() ?? null,
});

const ACTION_FROM_PT = (body: ActionBody): QueueAction => {
  const comment = body.comentario ?? '';
  switch (body.acao) {
    case 'puxar':
      return { type: 'claim' };
    case 'devolver':
      return { type: 'release', comment };
    case 'aguardar':
      return { type: 'wait', comment };
    case 'retomar':
      return { type: 'resume' };
    case 'resolver':
      return { type: 'resolve', comment };
    case 'cancelar':
      return { type: 'cancel', comment };
    case 'reabrir':
      return { type: 'reopen', comment };
    case 'mover':
      return { type: 'move', areaSlug: body.area ?? '', comment };
    case 'delegar':
      return { type: 'assign', assigneeId: body.pessoa_id ?? '', targetAreas: [], comment };
    case 'comentar':
      return { type: 'comment', comment };
  }
};

const toDetail = async (id: string, now: Date, scope: ManagerScope) => {
  const item = await queueService.detail(id, scope);
  return {
    ...toItem(item, now),
    referencia: item.sourceRef,
    documentos: item.documents.map((doc) => ({
      id: doc.id,
      arquivo: doc.fileName,
      tamanho: doc.fileSize,
      tipo: doc.fileType,
      enviado_por: doc.createdBy ? (item.documentUsers.get(doc.createdBy) ?? null) : null,
      enviado_em: doc.createdAt.toISOString(),
      retirado_em: doc.withdrawnAt?.toISOString() ?? null,
      retirado_por: doc.withdrawnBy ? (item.documentUsers.get(doc.withdrawnBy) ?? null) : null,
      motivo_retirada: doc.withdrawReason,
    })),
    lembretes: item.reminders.map((reminder) => {
      const fixedOn = day(reminder.fixedOn);
      const rule = {
        kind: reminder.kind as ReminderKind,
        businessDaysBefore: reminder.businessDaysBefore,
        fixedOn,
      };
      return {
        id: reminder.id,
        tipo: reminder.kind,
        dias_uteis_antes: reminder.businessDaysBefore,
        data: fixedOn,
        /** O dia em que o aviso passa a valer; nulo enquanto a tarefa não tem prazo. */
        avisa_em: reminderTriggerDay(rule, item.dueDateIso),
        descricao: reminderSummary(rule),
        nota: reminder.note,
        criado_por: reminder.createdBy
          ? (item.documentUsers.get(reminder.createdBy) ?? null)
          : null,
        criado_em: reminder.createdAt.toISOString(),
      };
    }),
    eventos: item.events.map((event) => ({
      tipo: event.kind,
      de: event.fromValue,
      para: event.toValue,
      comentario: event.comment,
      por: event.actor ? { id: event.actor.id, nome: event.actor.name } : null,
      em: event.at.toISOString(),
    })),
  };
};

export const listItems: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListItemsQuery;
    const now = new Date();
    const result = await queueService.list({
      view: query.visao,
      area: query.area,
      pendencies: query.pendencias,
      kind: query.tipo,
      fundId: query.fundo,
      userId: req.auth?.userId ?? '',
      scope: scopeOf(req),
    });
    res.json({
      itens: result.items.map((row) => toItem(row, now)),
      hoje: result.today,
      limite: result.limit,
    });
  } catch (error) {
    next(error);
  }
};

export const getSummary: RequestHandler = async (req, res, next) => {
  try {
    const now = new Date();
    const query = req.query as unknown as SummaryQuery;
    const summary = await queueService.summary(now, scopeOf(req), query.gestora);
    res.json({
      /** As gestoras que a pessoa enxerga, com o que cada uma tem em aberto. */
      gestoras: summary.managers.map((manager) => ({
        cnpj: manager.cnpj,
        nome: manager.name,
        abertas: manager.open,
        na_fila: manager.queued,
      })),
      filas: summary.areas.map((area) => ({
        area: area.area,
        nome: areaLabel(area.area),
        na_fila: area.inQueue.length,
        com_alguem: area.withSomeone.length,
        atrasados: area.overdue,
        espera_max_dias: area.maxWaitDays,
        espera_media_dias:
          area.avgWaitDays === null ? null : Math.round(area.avgWaitDays * 10) / 10,
        proximos: area.inQueue.slice(0, 5).map((state) => toItem(state.row, now)),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getItem: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    res.json({ item: await toDetail(req.params.id, new Date(), scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

export const createItem: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateItemBody;
    const now = new Date();
    const created = await queueService.create(
      {
        title: body.titulo,
        description: body.descricao ?? null,
        areaSlug: body.area ?? null,
        priority: PRIORITY_FROM_PT[body.prioridade],
        dueDate: body.prazo ?? null,
        fundId: body.fundo_id ?? null,
        // Sem área nem usuário, a tarefa é de quem cria; com usuário, é dele.
        mine: body.para_mim ?? (!body.area && !body.responsavel_id),
        assigneeId: body.responsavel_id ?? null,
        recurrence: body.recorrencia
          ? { rule: body.recorrencia.regra, endsOn: body.recorrencia.fim ?? null }
          : null,
      },
      actorOf(req),
      now,
    );
    res.status(201).json({ item: await toDetail(created.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

export const actOnItem: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const now = new Date();
    await queueService.act(
      req.params.id,
      ACTION_FROM_PT(req.body as ActionBody),
      actorOf(req),
      now,
    );
    res.json({ item: await toDetail(req.params.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

export const syncIngestion: RequestHandler = async (req, res, next) => {
  try {
    const result = await queueService.syncIngestion(new Date(), {
      evento: 'sincronizacao_manual',
      por: req.auth?.userId ?? null,
    });
    res.json({
      sincronizacao: {
        abertos: result.created,
        mantidos: result.reencountered,
        fechados: result.closed,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** As pessoas a quem se pode delegar, com as áreas de hoje. */
export const listPeople: RequestHandler = async (_req, res, next) => {
  try {
    const people = await queueService.people();
    res.json({
      pessoas: people.map((p) => ({
        id: p.id,
        nome: p.name,
        areas: p.areas.map((slug) => ({ area: slug, nome: areaLabel(slug) })),
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** Anexa um documento à tarefa (multipart, campo `arquivo`); devolve a tarefa com os documentos. */
export const postDocument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const file = req.file
      ? { bytes: req.file.buffer, name: req.file.originalname, type: req.file.mimetype }
      : null;
    const now = new Date();
    await queueService.addDocument(req.params.id, file, actorOf(req), now);
    res.status(201).json({ item: await toDetail(req.params.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

/** Baixa o arquivo do documento vigente. */
export const getDocumentFile: RequestHandler<{ docId: string }> = async (req, res, next) => {
  try {
    const file = await queueService.documentFile(req.params.docId, scopeOf(req));
    res.setHeader('Content-Type', file.type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    );
    res.send(file.bytes);
  } catch (error) {
    next(error);
  }
};

/** Retira o documento, com motivo; devolve a tarefa com os documentos. */
export const withdrawDocument: RequestHandler<{ docId: string }> = async (req, res, next) => {
  try {
    const now = new Date();
    const item = await queueService.withdrawDocument(
      req.params.docId,
      (req.body as WithdrawDocumentBody).motivo,
      actorOf(req),
      now,
    );
    res.json({ item: await toDetail(item.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

/** Cria a regra de lembrete da tarefa; devolve a tarefa com os lembretes. */
export const postReminder: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CreateReminderBody;
    const now = new Date();
    await queueService.addReminder(
      req.params.id,
      body.tipo === 'antes_do_prazo'
        ? {
            kind: 'antes_do_prazo',
            businessDaysBefore: body.dias_uteis_antes,
            fixedOn: null,
            note: body.nota ?? null,
          }
        : {
            kind: 'data_fixa',
            businessDaysBefore: null,
            fixedOn: body.data,
            note: body.nota ?? null,
          },
      actorOf(req),
      now,
    );
    res.status(201).json({ item: await toDetail(req.params.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

/** Cancela a regra de lembrete (com o histórico); devolve a tarefa com os lembretes. */
export const cancelReminder: RequestHandler<{ reminderId: string }> = async (req, res, next) => {
  try {
    const now = new Date();
    const item = await queueService.cancelReminder(req.params.reminderId, actorOf(req), now);
    res.json({ item: await toDetail(item.id, now, scopeOf(req)) });
  } catch (error) {
    next(error);
  }
};

export const stopRecurrence: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await queueService.stopRecurrence(req.params.id, actorOf(req), new Date());
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
