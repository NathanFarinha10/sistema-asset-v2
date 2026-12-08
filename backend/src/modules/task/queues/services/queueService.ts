import { dayInSaoPaulo } from '@shared/domain/calendar';
import { nextOccurrence, type RecurrenceRule } from '@shared/domain/recurrence';
import { isValidArea, WORK_AREAS } from '@shared/domain/areas';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/queueRepository';
import * as sources from '../repositories/sourcesRepository';
import { PENDENCY_KINDS, type PendencyKind } from '../types/dataPendency.types';
import {
  QUEUE_DOCUMENT_TYPES,
  type QueueOrigin,
  type QueuePriority,
  type QueueStatus,
} from '../types/queue.types';
import { pendenciesFromIngestion } from '../utils/fromIngestion';
import { pendenciesFromLoadReports, type LoadFinding } from '../utils/fromLoadReports';
import {
  applyAction,
  canManageDocuments,
  canWithdrawDocument,
  isManager,
  orderQueue,
  queueMilestones,
  queueSummary,
  taskDestinationProblem,
  type QueueAction,
  type QueueActor,
} from '../utils/queueRules';
import { planPendencySync } from '../utils/syncPlan';

/** A área dona de cada família de pendência (decisão do usuário: o backoffice). */
const areaOf = () => 'backoffice';

const titleOf = (kind: string) =>
  kind in PENDENCY_KINDS ? PENDENCY_KINDS[kind as PendencyKind].label : kind;

/**
 * As etiquetas de mesa pedidas, sem repetir: todas precisam ser mesa cadastrada na organização.
 * Pedir uma mesa que não existe é erro, e não descarte em silêncio (quem digita quer o efeito).
 */
async function validDeskSlugs(slugs: string[]): Promise<string[]> {
  const wanted = [...new Set(slugs)];
  const known = await repository.knownDeskSlugs(wanted);
  const unknown = wanted.filter((slug) => !known.includes(slug));
  if (unknown.length > 0) {
    throw new AppError(`Mesa não cadastrada na organização: ${unknown.join(', ')}.`, 400, {
      code: 'MESA_INVALIDA',
    });
  }
  return wanted;
}

export type ItemView = 'abertos' | 'na_fila' | 'comigo' | 'fechados' | 'fechados_comigo' | 'todos';

const STATUSES_OF: Record<ItemView, QueueStatus[] | undefined> = {
  abertos: ['OPEN', 'IN_PROGRESS', 'WAITING'],
  na_fila: ['OPEN'],
  comigo: ['OPEN', 'IN_PROGRESS', 'WAITING'],
  fechados: ['RESOLVED', 'CANCELED'],
  fechados_comigo: ['RESOLVED', 'CANCELED'],
  todos: undefined,
};

const toState = (row: repository.QueueItemRow) => ({
  ...row,
  // Texto do banco, gravado só pelos services desta fila (catálogo QUEUE_ORIGINS).
  origin: row.origin as QueueOrigin,
  dueDate: row.dueDate ? row.dueDate.toISOString().slice(0, 10) : null,
  /** A linha do banco, para quem monta a resposta. */
  row,
});

/**
 * A próxima ocorrência de uma tarefa recorrente (regra do pacote atividades): nasce da regra,
 * contada da primeira data, não da data em que se concluiu. A tarefa de uma área volta para a
 * fila, porque quem fez esta não é dono da rotina; sem área, fica com a pessoa da recorrência.
 */
async function nextOfRecurrence(item: repository.QueueItemDetailRow) {
  if (!item.recurrenceId || !item.recurrence || item.recurrence.stoppedAt || !item.dueDate) {
    return undefined;
  }
  const recurrence = await repository.findRecurrence(item.recurrenceId);
  if (!recurrence) return undefined;
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const next = nextOccurrence(
    recurrence.rule as unknown as RecurrenceRule,
    iso(recurrence.startsOn),
    recurrence.endsOn ? iso(recurrence.endsOn) : null,
    iso(item.dueDate),
  );
  if (!next) return undefined;
  const assigneeId = recurrence.areaSlug ? null : recurrence.assigneeId;
  const now = new Date();
  return {
    recurrenceId: recurrence.id,
    note: 'Próxima ocorrência da tarefa recorrente.',
    draft: {
      origin: 'pessoa',
      kind: 'atividade',
      title: recurrence.title,
      description: recurrence.description,
      areaSlug: recurrence.areaSlug,
      deskSlugs: recurrence.deskSlugs,
      assigneeId,
      priority: recurrence.priority as QueuePriority,
      dueDate: next,
      fundId: recurrence.fundId,
      createdBy: recurrence.createdBy,
      queuedAt: recurrence.areaSlug ? now : null,
      claimedAt: assigneeId ? now : null,
    },
  };
}

export const queueService = {
  /** Os itens de uma visão, na ordem da fila quando a visão é de itens abertos. */
  async list(params: {
    view: ItemView;
    area?: string;
    pendencies?: boolean;
    kind?: string;
    fundId?: string;
    userId: string;
  }) {
    const rows = await repository.listItems({
      areaSlug: params.area,
      statuses: STATUSES_OF[params.view],
      ...(params.view === 'na_fila' ? { assigneeId: null } : {}),
      ...(params.view === 'comigo' || params.view === 'fechados_comigo'
        ? { assigneeId: params.userId }
        : {}),
      ...(params.pendencies === true
        ? {
            excludeOrigins: ['pessoa', 'esteira', 'estruturacao', 'oportunidade', 'relacionamento'],
          }
        : {}),
      kind: params.kind,
      fundId: params.fundId,
    });
    const states = rows.map(toState);
    const ordered =
      params.view === 'fechados' || params.view === 'fechados_comigo' || params.view === 'todos'
        ? states
        : orderQueue(states);
    return {
      items: ordered.map((state) => state.row),
      limit: repository.ITEM_LIST_LIMIT,
      today: dayInSaoPaulo(new Date()),
    };
  },

  /** Uma linha por área, mesmo vazia (regra 9). */
  async summary(now: Date) {
    const rows = (await repository.openItemsForSummary()).map(toState);
    return queueSummary(
      rows,
      WORK_AREAS.map((area) => area.slug),
      now,
    );
  },

  async detail(id: string) {
    const item = await repository.findItem(id);
    if (!item) throw new AppError('Item não encontrado.', 404, { code: 'ITEM_NAO_ENCONTRADO' });
    // Quem enviou e quem retirou cada documento, pelo nome.
    const userIds = [
      ...new Set(item.documents.flatMap((d) => [d.createdBy, d.withdrawnBy])),
    ].filter((userId): userId is string => userId !== null);
    return {
      ...item,
      dueDateIso: item.dueDate ? item.dueDate.toISOString().slice(0, 10) : null,
      documentUsers: await repository.userNames(userIds),
    };
  },

  /**
   * Anexa um documento à tarefa (27/11/2026), de qualquer origem e em qualquer situação. O arquivo
   * vai para o armazenamento por hash (ADR 0007) e o histórico do item registra o envio.
   */
  async addDocument(
    itemId: string,
    file: { bytes: Buffer; name: string; type: string } | null,
    actor: QueueActor,
    now = new Date(),
  ) {
    const item = await repository.findItem(itemId);
    if (!item) throw new AppError('Item não encontrado.', 404, { code: 'ITEM_NAO_ENCONTRADO' });
    const withAreas = { ...actor, areas: await repository.currentAreasOf(actor.userId) };
    if (!canManageDocuments(toState(item), withAreas)) {
      throw new AppError(
        'Anexa documento quem está com a tarefa, quem a criou, quem é da área, a gestão ou o administrador.',
        403,
        { code: 'SEM_PERMISSAO' },
      );
    }
    if (!file) {
      throw new AppError('Anexe o arquivo do documento.', 400, { code: 'DOCUMENTO_VAZIO' });
    }
    if (!QUEUE_DOCUMENT_TYPES.includes(file.type)) {
      throw new AppError(
        'Formato não aceito: anexe PDF, imagem, Word, Excel, PowerPoint, CSV ou texto.',
        400,
        {
          code: 'FORMATO_NAO_ACEITO',
        },
      );
    }
    const sha = sha256Hex(file.bytes);
    await rawFileStore.put({
      key: rawFileKey('tarefas', sha),
      bytes: file.bytes,
      contentType: file.type,
    });
    const createdBy = (await repository.userExists(actor.userId)) ? actor.userId : null;
    await repository.createDocument({
      itemId,
      fileName: file.name,
      fileSha256: sha,
      fileSize: file.bytes.length,
      fileType: file.type,
      createdBy,
      now,
    });
    return this.detail(itemId);
  },

  /** Os bytes do documento vigente; o retirado não se baixa mais (o registro continua). */
  async documentFile(documentId: string) {
    const doc = await repository.findDocument(documentId);
    if (!doc || doc.withdrawnAt) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    const bytes = await rawFileStore.get(rawFileKey('tarefas', doc.fileSha256));
    return { bytes, name: doc.fileName, type: doc.fileType };
  },

  /** Retira o documento, com motivo: ele não se apaga, e o histórico do item registra a retirada. */
  async withdrawDocument(documentId: string, reason: string, actor: QueueActor, now = new Date()) {
    const doc = await repository.findDocument(documentId);
    if (!doc) {
      throw new AppError('Documento não encontrado.', 404, { code: 'DOCUMENTO_NAO_ENCONTRADO' });
    }
    if (doc.withdrawnAt) {
      throw new AppError('O documento já foi retirado.', 409, { code: 'DOCUMENTO_RETIRADO' });
    }
    const withAreas = { ...actor, areas: await repository.currentAreasOf(actor.userId) };
    const item = { ...doc.item, origin: doc.item.origin as QueueOrigin };
    if (!canWithdrawDocument(item, withAreas, doc.createdBy)) {
      throw new AppError(
        'Retira o documento quem o anexou, quem está com a tarefa, quem a criou, quem é da área, a gestão ou o administrador.',
        403,
        { code: 'SEM_PERMISSAO' },
      );
    }
    const by = (await repository.userExists(actor.userId)) ? actor.userId : null;
    await repository.withdrawDocument({
      id: doc.id,
      itemId: doc.itemId,
      fileName: doc.fileName,
      by,
      reason: reason.trim(),
      now,
    });
    return this.detail(doc.itemId);
  },

  /**
   * Atividade de pessoa: quem cria escolhe a área (ou nenhuma), o prazo e se fica com ela. Com
   * recorrência, o prazo é a primeira ocorrência e concluir abre a próxima.
   */
  async create(
    input: {
      title: string;
      description: string | null;
      areaSlug: string | null;
      /** As mesas da atividade, como etiqueta. */
      deskSlugs: string[];
      priority: QueuePriority;
      dueDate: string | null;
      fundId: string | null;
      mine: boolean;
      /** Atribui direto a este usuário (sem fila). */
      assigneeId: string | null;
      recurrence: { rule: RecurrenceRule; endsOn: string | null } | null;
    },
    actor: QueueActor,
    now: Date,
  ) {
    if (input.areaSlug && !isValidArea(input.areaSlug)) {
      throw new AppError('Área inválida.', 400, { code: 'AREA_INVALIDA' });
    }
    const destination = taskDestinationProblem(input);
    if (destination) throw new AppError(destination.message, 400, { code: destination.code });
    if (input.assigneeId && !(await repository.userExists(input.assigneeId))) {
      throw new AppError('O usuário escolhido não está no cadastro de usuários.', 400, {
        code: 'PESSOA_INVALIDA',
      });
    }
    const deskSlugs = await validDeskSlugs(input.deskSlugs);
    const createdBy = (await repository.userExists(actor.userId)) ? actor.userId : null;
    if (input.mine && !createdBy) {
      throw new AppError('Seu usuário não está no cadastro de usuários; peça à Gestão.', 409, {
        code: 'USUARIO_SEM_CADASTRO',
      });
    }
    if (input.recurrence) {
      if (!input.recurrence.rule.unit) {
        throw new AppError('Escolha de quanto em quanto a tarefa se repete.', 400, {
          code: 'RECORRENCIA_INVALIDA',
        });
      }
      if (!input.dueDate) {
        throw new AppError('A tarefa recorrente precisa do prazo da primeira ocorrência.', 400, {
          code: 'RECORRENCIA_SEM_PRAZO',
        });
      }
      if (input.recurrence.endsOn && input.recurrence.endsOn < input.dueDate) {
        throw new AppError('O fim da recorrência é anterior à primeira ocorrência.', 400, {
          code: 'RECORRENCIA_INVALIDA',
        });
      }
    }
    const assigneeId = input.assigneeId ?? (input.mine ? createdBy : null);
    const milestones = queueMilestones(null, { areaSlug: input.areaSlug, assigneeId }, now);
    return repository.createItem(
      {
        origin: 'pessoa',
        kind: 'atividade',
        title: input.title,
        description: input.description,
        areaSlug: input.areaSlug,
        deskSlugs,
        assigneeId,
        priority: input.priority,
        dueDate: input.dueDate,
        fundId: input.fundId,
        createdBy,
        queuedAt: milestones.queuedAt,
        claimedAt: assigneeId ? (milestones.claimedAt ?? now) : null,
      },
      input.recurrence && input.dueDate
        ? {
            rule: input.recurrence.rule,
            startsOn: input.dueDate,
            endsOn: input.recurrence.endsOn,
          }
        : null,
    );
  },

  /** As pessoas a quem se pode delegar, com as áreas de hoje. */
  people: () => repository.people(),

  /** As mesas da organização que se pode usar como etiqueta, com o nome de hoje. */
  desks: () => repository.deskCatalog(),

  /** Encerra a recorrência: a ocorrência aberta continua, e concluir não abre outra. */
  async stopRecurrence(id: string, actor: QueueActor, now: Date) {
    const recurrence = await repository.findRecurrence(id);
    if (!recurrence) {
      throw new AppError('Recorrência não encontrada.', 404, { code: 'NAO_ENCONTRADO' });
    }
    if (recurrence.stoppedAt) {
      throw new AppError('A recorrência já foi encerrada.', 409, { code: 'RECORRENCIA_ENCERRADA' });
    }
    if (recurrence.createdBy !== actor.userId && !isManager(actor)) {
      throw new AppError('Encerra quem criou a tarefa, a gestão ou o administrador.', 403, {
        code: 'SEM_PERMISSAO',
      });
    }
    await repository.stopRecurrence(id, actor.userId, now);
  },

  /** Puxar, devolver, aguardar, retomar, resolver, cancelar, reabrir, mudar de área, comentar. */
  async act(id: string, action: QueueAction, actor: QueueActor, now: Date) {
    const item = await repository.findItem(id);
    if (!item) throw new AppError('Item não encontrado.', 404, { code: 'ITEM_NAO_ENCONTRADO' });
    if (action.type === 'move' && !isValidArea(action.areaSlug)) {
      throw new AppError('Área inválida.', 400, { code: 'AREA_INVALIDA' });
    }
    if (action.type === 'tag') {
      action = { ...action, deskSlugs: await validDeskSlugs([...action.deskSlugs]) };
    }
    if (action.type === 'assign') {
      if (!(await repository.userExists(action.assigneeId))) {
        throw new AppError('A pessoa escolhida não está no cadastro de usuários.', 400, {
          code: 'PESSOA_INVALIDA',
        });
      }
      action = { ...action, targetAreas: await repository.currentAreasOf(action.assigneeId) };
    }
    if (action.type === 'claim' && !(await repository.userExists(actor.userId))) {
      throw new AppError('Seu usuário não está no cadastro de usuários; peça à Gestão.', 409, {
        code: 'USUARIO_SEM_CADASTRO',
      });
    }
    const actorWithAreas = { ...actor, areas: await repository.currentAreasOf(actor.userId) };
    const result = applyAction(toState(item), action, actorWithAreas, now);
    if (!result.ok) {
      const status =
        result.code === 'ITEM_JA_PUXADO' ? 409 : result.code === 'SEM_PERMISSAO' ? 403 : 400;
      throw new AppError(result.message, status, { code: result.code });
    }
    const actorId = (await repository.userExists(actor.userId)) ? actor.userId : null;
    const saved = await repository.updateGuarded({
      id,
      expected: { status: item.status, assigneeId: item.assigneeId },
      patch: result.patch,
      event: { ...result.event, actorId },
      dedupeKey: item.dedupeKey,
      followUp: action.type === 'resolve' ? await nextOfRecurrence(item) : undefined,
    });
    if (saved === 'duplicado') {
      throw new AppError('Já existe um item aberto para o mesmo problema.', 409, {
        code: 'JA_EXISTE_ITEM_ABERTO',
      });
    }
    if (saved === 'conflito') {
      throw new AppError('O item mudou enquanto você agia; recarregue e tente de novo.', 409, {
        code: 'CONFLITO',
      });
    }
    return this.detail(id);
  },

  /**
   * Sincroniza as pendências da ingestão com a fila: lê os achados vigentes (última execução
   * de cada arquivo, carteiras vigentes), abre o que é novo e fecha o que sumiu. Idempotente.
   */
  async syncIngestion(now: Date, trigger: Record<string, unknown>) {
    const drafts = pendenciesFromIngestion(await sources.currentIngestionFindings(), {
      areaOf,
      origin: 'ingestão do XML ANBIMA',
    });
    const plan = planPendencySync(drafts, await repository.openItemsOf('ingestao'), {
      today: dayInSaoPaulo(now),
      covers: () => true,
    });
    return repository.applySync({ origin: 'ingestao', plan, titleOf, sourceRef: trigger, now });
  },

  /**
   * Sincroniza as pendências das cargas do cadastro. Os achados vêm do plano recomputado pela
   * carga (o script compõe); as propostas de união abertas vêm do banco.
   */
  async syncRegistration(findings: LoadFinding[], now: Date, trigger: Record<string, unknown>) {
    const unions = (await sources.pendingUnionProposals()).map((p): LoadFinding => ({
      kind: 'uniao_a_decidir',
      proposalId: p.id,
      reason: p.reason,
      memberCount: p.memberCount,
    }));
    const drafts = pendenciesFromLoadReports(
      [...findings, ...unions],
      await sources.registrySubjects(),
      {
        areaOf,
        origin: 'carga inicial do cadastro (sistema anterior)',
      },
    );
    const plan = planPendencySync(drafts, await repository.openItemsOf('cadastro'), {
      today: dayInSaoPaulo(now),
      covers: () => true,
    });
    return repository.applySync({ origin: 'cadastro', plan, titleOf, sourceRef: trigger, now });
  },
};
