import type { WorkItemDraft } from '@shared/database/workQueue';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/relationRepository';
import type {
  CreateContactBody,
  CreateInteractionBody,
  CreatePartyBody,
  CreateTaskBody,
  MovePartyBody,
  MoveTaskBody,
  UpdateContactBody,
  UpdatePartyBody,
  UpdateTaskBody,
} from '../schemas/relationSchemas';
import { summarizeRelations } from '../utils/relationEngine';
import {
  checkDocument,
  isTaskOpen,
  PARTY_STAGES,
  planPartyMove,
  planTaskMove,
  QUEUE_PRIORITY,
  TASK_COLUMNS,
} from '../utils/relationRules';

/**
 * Relações com Investidores (pedido do usuário de 9/12/2026). Escrever pede `gerir_oportunidades`
 * (na rota). A tarefa de captação abre um item em Atividades para a pessoa responsável.
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const toDay = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });
const notFoundParty = () => fail(404, 'RELACAO_NAO_ENCONTRADA', 'Relação não encontrada.');
const notFoundTask = () => fail(404, 'TAREFA_NAO_ENCONTRADA', 'Tarefa não encontrada.');
const notFoundContact = () => fail(404, 'CONTATO_NAO_ENCONTRADO', 'Contato não encontrado.');

const unique = (list: string[] | undefined) => (list ? [...new Set(list)] : undefined);

async function checkRefs(body: { pessoa_id?: string | null; responsavel_id?: string | null }) {
  if (body.pessoa_id && !(await repository.personExists(body.pessoa_id))) {
    throw fail(400, 'PESSOA_NAO_ENCONTRADA', 'A pessoa não existe no Cadastro.');
  }
  if (body.responsavel_id && !(await repository.userExists(body.responsavel_id))) {
    throw fail(400, 'RESPONSAVEL_NAO_ENCONTRADO', 'O responsável não existe ou está inativo.');
  }
}

function documentOf(text: string | null | undefined) {
  const check = checkDocument(text);
  if (!check.ok) throw fail(400, check.code, check.message);
  return check.document;
}

/** O item de Atividades que entrega a tarefa de captação à pessoa responsável. */
function taskItem(task: {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  dueDate: string | null;
  assigneeId: string;
  partyId: string;
  partyName: string;
}): WorkItemDraft {
  return {
    origin: repository.RELATION_ORIGIN,
    kind: 'tarefa_relacionamento',
    title: task.title,
    description: [task.partyName, task.description].filter(Boolean).join(' · '),
    areaSlug: null,
    assigneeId: task.assigneeId,
    priority: QUEUE_PRIORITY[task.priority as keyof typeof QUEUE_PRIORITY] ?? 'MEDIUM',
    dueDate: task.dueDate,
    subjectType: 'relacao',
    subjectId: task.partyId,
    subjectLabel: task.partyName,
    fundId: null,
    details: {
      tarefa_id: task.id,
      relacao_id: task.partyId,
      rota: `/oportunidades/investidores?aba=tarefas&tarefa=${task.id}`,
    },
    sourceRef: { tarefa_id: task.id },
    dedupeKey: repository.taskQueueKey(task.id),
  };
}

export const relationService = {
  options: async () => ({ users: await repository.activeUsers() }),

  searchPeople: (term: string) => repository.searchPeople(term),
  searchParties: (term: string) => repository.searchParties(term),

  /* ------------------------------------------ relações ----------------------------------------- */

  async list(filters: repository.PartyFilters) {
    const rows = await repository.listParties(filters);
    const owners = await repository.userNames(rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
    return { rows, owners };
  },

  /** O painel: o motor lê as relações, as tarefas e as interações e devolve os números. */
  async dashboard(now = new Date()) {
    const since = new Date(now.getTime() - 366 * 86_400_000);
    const { parties, tasks, interactions } = await repository.engineInputs(since);
    const summary = summarizeRelations(
      parties.map((p) => ({
        id: p.id,
        stage: p.stage,
        playerType: p.playerType,
        institutionTypes: p.institutionTypes,
        areas: p.areas,
        classification: p.classification,
        estimatedTicket: p.estimatedTicket === null ? null : Number(p.estimatedTicket.toString()),
        createdAt: p.createdAt,
        closedAt: p.closedAt,
        lastInteractionAt: p.interactions[0]?.occurredAt ?? null,
      })),
      tasks.map((t) => ({
        id: t.id,
        column: t.column,
        dueDate: toDay(t.dueDate),
        doneAt: t.doneAt,
      })),
      interactions,
      now,
    );
    const byId = new Map(parties.map((p) => [p.id, p]));
    const owners = await repository.userNames(
      summary.stale.ids.slice(0, 8).flatMap((id) => {
        const owner = byId.get(id)?.ownerId;
        return owner ? [owner] : [];
      }),
    );
    return { summary, byId, owners };
  },

  async detail(id: string) {
    const row = await repository.findParty(id);
    if (!row) throw notFoundParty();
    const users = await repository.userNames(
      [
        row.ownerId,
        ...row.stageEvents.map((e) => e.by),
        ...row.interactions.map((i) => i.createdBy),
        ...row.tasks.map((t) => t.assigneeId),
      ].filter((x): x is string => Boolean(x)),
    );
    const people = await repository.personNames(row.personId ? [row.personId] : []);
    return { row, users, personName: row.personId ? (people.get(row.personId) ?? null) : null };
  },

  async create(body: CreatePartyBody, by: string | null) {
    await checkRefs(body);
    return repository.createParty(
      {
        name: body.nome,
        document: documentOf(body.documento),
        personId: body.pessoa_id ?? null,
        playerType: body.tipo_player,
        institutionTypes: unique(body.instituicoes) ?? [],
        areas: unique(body.areas) ?? [],
        classification: body.classificacao ?? null,
        source: body.origem ?? null,
        website: body.site ?? null,
        city: body.cidade ?? null,
        estimatedTicket: body.ticket_estimado ?? null,
        ownerId: body.responsavel_id ?? by,
        notes: body.observacoes ?? null,
        createdBy: by,
      },
      PARTY_STAGES[0].id,
    );
  },

  async update(id: string, body: UpdatePartyBody) {
    if (!(await repository.findParty(id))) throw notFoundParty();
    await checkRefs(body);
    await repository.updateParty(id, {
      ...(body.nome !== undefined ? { name: body.nome } : {}),
      ...(body.documento !== undefined ? { document: documentOf(body.documento) } : {}),
      ...(body.pessoa_id !== undefined ? { personId: body.pessoa_id } : {}),
      ...(body.tipo_player !== undefined ? { playerType: body.tipo_player } : {}),
      ...(body.instituicoes !== undefined ? { institutionTypes: unique(body.instituicoes) } : {}),
      ...(body.areas !== undefined ? { areas: unique(body.areas) } : {}),
      ...(body.classificacao !== undefined ? { classification: body.classificacao } : {}),
      ...(body.origem !== undefined ? { source: body.origem } : {}),
      ...(body.site !== undefined ? { website: body.site } : {}),
      ...(body.cidade !== undefined ? { city: body.cidade } : {}),
      ...(body.ticket_estimado !== undefined ? { estimatedTicket: body.ticket_estimado } : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  async move(id: string, body: MovePartyBody, by: string | null, now = new Date()) {
    const row = await repository.findParty(id);
    if (!row) throw notFoundParty();
    const plan = planPartyMove(row.stage, body.etapa, { reason: body.motivo }, now);
    if (!plan.ok) throw fail(plan.code === 'MESMA_ETAPA' ? 409 : 400, plan.code, plan.message);
    await repository.moveParty({
      id,
      from: row.stage,
      to: body.etapa,
      closedAt: plan.closedAt,
      lostReason: plan.lostReason,
      note: body.nota ?? null,
      by,
      now,
    });
  },

  /* ------------------------------------------- contatos ---------------------------------------- */

  async addContact(partyId: string, body: CreateContactBody, by: string | null) {
    if (!(await repository.findParty(partyId))) throw notFoundParty();
    return repository.createContact({
      partyId,
      name: body.nome,
      role: body.cargo ?? null,
      email: body.email ?? null,
      phone: body.telefone ?? null,
      isPrimary: body.principal ?? false,
      notes: body.observacoes ?? null,
      createdBy: by,
    });
  },

  async updateContact(id: string, body: UpdateContactBody) {
    const contact = await repository.findContact(id);
    if (!contact) throw notFoundContact();
    if (contact.endedAt) {
      throw fail(409, 'CONTATO_ENCERRADO', 'O contato está encerrado; cadastre outro.');
    }
    await repository.updateContact(id, contact.partyId, {
      ...(body.nome !== undefined ? { name: body.nome } : {}),
      ...(body.cargo !== undefined ? { role: body.cargo } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.telefone !== undefined ? { phone: body.telefone } : {}),
      ...(body.principal !== undefined ? { isPrimary: body.principal } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  async endContact(id: string, by: string | null, now = new Date()) {
    const contact = await repository.findContact(id);
    if (!contact) throw notFoundContact();
    if (contact.endedAt) throw fail(409, 'CONTATO_ENCERRADO', 'O contato já está encerrado.');
    await repository.endContact(id, by, now);
  },

  /* ------------------------------------------ interações --------------------------------------- */

  async addInteraction(
    partyId: string,
    body: CreateInteractionBody,
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.findParty(partyId))) throw notFoundParty();
    if (body.contato_id) {
      const contact = await repository.findContact(body.contato_id);
      if (!contact || contact.partyId !== partyId) {
        throw fail(400, 'CONTATO_DE_OUTRA_RELACAO', 'O contato não é desta relação.');
      }
    }
    const occurredAt = body.data ? day(body.data) : now;
    if (occurredAt.getTime() > now.getTime() + 86_400_000) {
      throw fail(400, 'DATA_FUTURA', 'A interação não pode estar no futuro; crie uma tarefa.');
    }
    return repository.createInteraction({
      partyId,
      contactId: body.contato_id ?? null,
      kind: body.tipo,
      summary: body.resumo,
      occurredAt,
      createdBy: by,
    });
  },

  /* -------------------------------------------- tarefas ---------------------------------------- */

  async tasks(
    filters: { assigneeId?: string; partyId?: string; includeClosed?: boolean },
    now = new Date(),
  ) {
    const rows = await repository.listTasks({
      ...filters,
      doneSince: new Date(now.getTime() - 30 * 86_400_000),
    });
    const users = await repository.userNames(rows.map((r) => r.assigneeId));
    return { rows, users };
  },

  async createTask(body: CreateTaskBody, by: string | null, now = new Date()) {
    const party = await repository.findParty(body.relacao_id);
    if (!party) throw notFoundParty();
    const assigneeId = body.responsavel_id ?? by;
    if (!assigneeId)
      throw fail(400, 'RESPONSAVEL_OBRIGATORIO', 'Escolha quem responde pela tarefa.');
    await checkRefs({ responsavel_id: assigneeId });
    if (body.contato_id) {
      const contact = await repository.findContact(body.contato_id);
      if (!contact || contact.partyId !== party.id) {
        throw fail(400, 'CONTATO_DE_OUTRA_RELACAO', 'O contato não é desta relação.');
      }
    }
    const column = body.coluna ?? TASK_COLUMNS[0].id;
    if (!isTaskOpen(column)) {
      throw fail(400, 'COLUNA_INVALIDA', 'A tarefa nova nasce numa coluna em andamento.');
    }
    const priority = body.prioridade ?? 'media';
    return repository.createTask(
      {
        partyId: party.id,
        contactId: body.contato_id ?? null,
        title: body.titulo,
        description: body.descricao ?? null,
        column,
        priority,
        dueDate: body.prazo ? day(body.prazo) : null,
        assigneeId,
        createdBy: by,
      },
      (id) =>
        taskItem({
          id,
          title: body.titulo,
          description: body.descricao ?? null,
          priority,
          dueDate: body.prazo ?? null,
          assigneeId,
          partyId: party.id,
          partyName: party.name,
        }),
      by,
      now,
    );
  },

  async updateTask(id: string, body: UpdateTaskBody, by: string | null, now = new Date()) {
    const task = await repository.findTask(id);
    if (!task) throw notFoundTask();
    if (!isTaskOpen(task.column)) {
      throw fail(409, 'TAREFA_ENCERRADA', 'A tarefa está encerrada; abra outra.');
    }
    await checkRefs({ responsavel_id: body.responsavel_id });
    if (body.contato_id) {
      const contact = await repository.findContact(body.contato_id);
      if (!contact || contact.partyId !== task.partyId) {
        throw fail(400, 'CONTATO_DE_OUTRA_RELACAO', 'O contato não é desta relação.');
      }
    }
    const next = {
      title: body.titulo ?? task.title,
      description: body.descricao !== undefined ? body.descricao : task.description,
      priority: body.prioridade ?? task.priority,
      dueDate: body.prazo !== undefined ? body.prazo : toDay(task.dueDate),
      assigneeId: body.responsavel_id ?? task.assigneeId,
    };
    const assigneeChanged = next.assigneeId !== task.assigneeId;
    const names = assigneeChanged
      ? await repository.userNames([task.assigneeId, next.assigneeId, ...(by ? [by] : [])])
      : new Map<string, string>();
    await repository.updateTask({
      id,
      data: {
        title: next.title,
        description: next.description,
        priority: next.priority,
        dueDate: next.dueDate ? day(next.dueDate) : null,
        assigneeId: next.assigneeId,
        ...(body.contato_id !== undefined ? { contactId: body.contato_id } : {}),
      },
      item: taskItem({ id, partyId: task.partyId, partyName: task.party.name, ...next }),
      assigneeChanged,
      comment: `Reatribuída de ${names.get(task.assigneeId) ?? 'o responsável anterior'} para ${names.get(next.assigneeId) ?? 'o novo responsável'} por ${by ? (names.get(by) ?? 'alguém') : 'o sistema'}.`,
      by,
      now,
    });
  },

  async moveTask(id: string, body: MoveTaskBody, by: string | null, now = new Date()) {
    const task = await repository.findTask(id);
    if (!task) throw notFoundTask();
    const plan = planTaskMove(task.column, body.coluna, now);
    if (!plan.ok) {
      throw fail(plan.code === 'MESMA_COLUNA' ? 409 : 400, plan.code, plan.message);
    }
    await repository.moveTask({
      id,
      to: body.coluna,
      doneAt: plan.doneAt,
      closeItem: plan.closeItem,
      by,
      now,
    });
  },
};
