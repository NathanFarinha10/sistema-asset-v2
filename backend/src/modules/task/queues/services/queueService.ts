import { dayInSaoPaulo } from '@shared/domain/calendar';
import { isValidArea, WORK_AREAS } from '@shared/domain/areas';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/queueRepository';
import * as sources from '../repositories/sourcesRepository';
import { PENDENCY_KINDS, type PendencyKind } from '../types/dataPendency.types';
import type { QueueOrigin, QueuePriority, QueueStatus } from '../types/queue.types';
import { pendenciesFromIngestion } from '../utils/fromIngestion';
import { pendenciesFromLoadReports, type LoadFinding } from '../utils/fromLoadReports';
import {
  applyAction,
  orderQueue,
  queueMilestones,
  queueSummary,
  type QueueAction,
  type QueueActor,
} from '../utils/queueRules';
import { planPendencySync } from '../utils/syncPlan';

/** A área dona de cada família de pendência (decisão do usuário: o backoffice). */
const areaOf = () => 'backoffice';

const titleOf = (kind: string) =>
  kind in PENDENCY_KINDS ? PENDENCY_KINDS[kind as PendencyKind].label : kind;

export type ItemView = 'abertos' | 'na_fila' | 'comigo' | 'fechados' | 'todos';

const STATUSES_OF: Record<ItemView, QueueStatus[] | undefined> = {
  abertos: ['OPEN', 'IN_PROGRESS', 'WAITING'],
  na_fila: ['OPEN'],
  comigo: ['OPEN', 'IN_PROGRESS', 'WAITING'],
  fechados: ['RESOLVED', 'CANCELED'],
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
      ...(params.view === 'comigo' ? { assigneeId: params.userId } : {}),
      ...(params.pendencies === true ? { excludeOrigins: ['pessoa', 'esteira'] } : {}),
      kind: params.kind,
      fundId: params.fundId,
    });
    const states = rows.map(toState);
    const ordered =
      params.view === 'fechados' || params.view === 'todos' ? states : orderQueue(states);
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
    return { ...item, dueDateIso: item.dueDate ? item.dueDate.toISOString().slice(0, 10) : null };
  },

  /** Atividade de pessoa: quem cria escolhe a área (ou nenhuma) e o prazo. */
  async create(
    input: {
      title: string;
      description: string | null;
      areaSlug: string | null;
      priority: QueuePriority;
      dueDate: string | null;
      fundId: string | null;
    },
    actor: QueueActor,
    now: Date,
  ) {
    if (input.areaSlug && !isValidArea(input.areaSlug)) {
      throw new AppError('Área inválida.', 400, { code: 'AREA_INVALIDA' });
    }
    const createdBy = (await repository.userExists(actor.userId)) ? actor.userId : null;
    return repository.createItem({
      origin: 'pessoa',
      kind: 'atividade',
      ...input,
      createdBy,
      queuedAt: queueMilestones(null, { areaSlug: input.areaSlug, assigneeId: null }, now).queuedAt,
    });
  },

  /** Puxar, devolver, aguardar, retomar, resolver, cancelar, reabrir, mudar de área, comentar. */
  async act(id: string, action: QueueAction, actor: QueueActor, now: Date) {
    const item = await repository.findItem(id);
    if (!item) throw new AppError('Item não encontrado.', 404, { code: 'ITEM_NAO_ENCONTRADO' });
    if (action.type === 'move' && !isValidArea(action.areaSlug)) {
      throw new AppError('Área inválida.', 400, { code: 'AREA_INVALIDA' });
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
