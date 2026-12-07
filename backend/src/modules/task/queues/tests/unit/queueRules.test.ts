import { describe, expect, it } from 'vitest';

import {
  applyAction,
  canClaim,
  canManageDocuments,
  canWithdrawDocument,
  daysSince,
  dueBucket,
  isInQueue,
  orderQueue,
  queueMilestones,
  queueSummary,
  taskDestinationProblem,
  type QueueActor,
  type QueueItemState,
} from '../../utils/queueRules';

const NOW = new Date('2026-10-27T12:00:00.000Z');
const BEFORE = new Date('2026-10-20T09:00:00.000Z');
const AREAS = ['backoffice', 'analise', 'monitoramento', 'gestao'];

const item = (over: Partial<QueueItemState> & { id?: string } = {}) => ({
  id: 'x',
  origin: 'pessoa' as const,
  status: 'OPEN' as const,
  areaSlug: 'backoffice',
  deskSlugs: [] as string[],
  assigneeId: null,
  priority: 'MEDIUM' as const,
  dueDate: null,
  queuedAt: BEFORE,
  claimedAt: null,
  createdAt: BEFORE,
  createdBy: 'u-criador',
  ...over,
});

const ana: QueueActor = { userId: 'u-ana', permissions: ['Operações'], areas: ['backoffice'] };
const gestor: QueueActor = { userId: 'u-gestor', permissions: ['Diretor de gestão'], areas: [] };
const outro: QueueActor = {
  userId: 'u-outro',
  permissions: ['Gestor de portfólio'],
  areas: ['analise'],
};

describe('quem pode puxar (regra 4)', () => {
  it('quem é da área puxa; quem não é, não', () => {
    expect(canClaim(ana, 'backoffice')).toBe(true);
    expect(canClaim(ana, 'analise')).toBe(false);
    expect(
      canClaim({ userId: 'u', permissions: ['Gestor de portfólio'], areas: [] }, 'backoffice'),
    ).toBe(false);
  });

  it('gestão e administrador puxam de qualquer fila', () => {
    expect(canClaim(gestor, 'analise')).toBe(true);
    expect(canClaim({ userId: 'u', permissions: ['Administrador'], areas: [] }, 'backoffice')).toBe(
      true,
    );
  });

  it('item sem área não tem fila de onde puxar', () => {
    expect(canClaim(gestor, null)).toBe(false);
  });
});

describe('estar na fila (regra 1)', () => {
  it('tem área, ninguém pegou e está aberto', () => {
    expect(isInQueue(item())).toBe(true);
    expect(isInQueue(item({ assigneeId: 'u-ana' }))).toBe(false);
    expect(isInQueue(item({ areaSlug: null }))).toBe(false);
    expect(isInQueue(item({ status: 'RESOLVED' }))).toBe(false);
  });
});

describe('marcos da fila (regra 7)', () => {
  it('novo com área e sem responsável entra na fila agora', () => {
    expect(queueMilestones(null, { areaSlug: 'backoffice', assigneeId: null }, NOW)).toEqual({
      queuedAt: NOW,
      claimedAt: null,
    });
  });

  it('editar sem mexer em área nem responsável não reinicia a espera', () => {
    const before = { areaSlug: 'backoffice', assigneeId: null, queuedAt: BEFORE, claimedAt: null };
    expect(queueMilestones(before, { areaSlug: 'backoffice', assigneeId: null }, NOW)).toEqual({
      queuedAt: BEFORE,
      claimedAt: null,
    });
  });

  it('puxar marca quando foi puxado e guarda quando entrou', () => {
    const before = { areaSlug: 'backoffice', assigneeId: null, queuedAt: BEFORE, claimedAt: null };
    expect(queueMilestones(before, { areaSlug: 'backoffice', assigneeId: 'u-ana' }, NOW)).toEqual({
      queuedAt: BEFORE,
      claimedAt: NOW,
    });
  });

  it('devolver à fila conta a espera de novo', () => {
    const before = {
      areaSlug: 'backoffice',
      assigneeId: 'u-ana',
      queuedAt: BEFORE,
      claimedAt: BEFORE,
    };
    expect(queueMilestones(before, { areaSlug: 'backoffice', assigneeId: null }, NOW)).toEqual({
      queuedAt: NOW,
      claimedAt: null,
    });
  });

  it('mudar de área é entrar numa fila nova', () => {
    const before = { areaSlug: 'backoffice', assigneeId: null, queuedAt: BEFORE, claimedAt: null };
    expect(queueMilestones(before, { areaSlug: 'analise', assigneeId: null }, NOW).queuedAt).toBe(
      NOW,
    );
  });

  it('sem área não há fila: os marcos somem', () => {
    const before = {
      areaSlug: 'backoffice',
      assigneeId: 'u-ana',
      queuedAt: BEFORE,
      claimedAt: BEFORE,
    };
    expect(queueMilestones(before, { areaSlug: null, assigneeId: 'u-ana' }, NOW)).toEqual({
      queuedAt: null,
      claimedAt: null,
    });
  });
});

describe('ordem e resumo da fila (regras 8 e 9)', () => {
  it('prioridade, depois prazo (sem prazo por último), depois quem chegou primeiro', () => {
    const queue = orderQueue([
      item({ id: 'media-sem-prazo' }),
      item({ id: 'urgente', priority: 'URGENT', dueDate: '2026-12-01' }),
      item({ id: 'media-prazo', dueDate: '2026-11-01' }),
      item({ id: 'media-sem-prazo-velha', queuedAt: new Date('2026-10-01T00:00:00.000Z') }),
    ]);
    expect(queue.map((x) => x.id)).toEqual([
      'urgente',
      'media-prazo',
      'media-sem-prazo-velha',
      'media-sem-prazo',
    ]);
  });

  it('uma linha por área, mesmo vazia; separa fila de quem já pegou e mede a espera', () => {
    const summary = queueSummary(
      [
        item({ id: 'fila-1' }),
        item({ id: 'fila-2', queuedAt: new Date('2026-10-26T12:00:00.000Z') }),
        item({ id: 'com-ana', assigneeId: 'u-ana', status: 'IN_PROGRESS', dueDate: '2026-10-20' }),
        item({ id: 'feita', status: 'RESOLVED' }),
        item({ id: 'sem-area', areaSlug: null }),
      ],
      AREAS,
      NOW,
    );
    expect(summary.map((s) => s.area)).toEqual(AREAS);
    const [backoffice, credit] = summary;
    expect(backoffice.inQueue).toHaveLength(2);
    expect(backoffice.withSomeone).toHaveLength(1);
    expect(backoffice.overdue).toBe(1);
    expect(backoffice.maxWaitDays).toBe(7);
    expect(backoffice.avgWaitDays).toBe(4);
    expect(credit.inQueue).toHaveLength(0);
    expect(credit.maxWaitDays).toBeNull();
  });

  it('espera em dias inteiros, nunca negativa', () => {
    expect(daysSince(BEFORE, NOW)).toBe(7);
    expect(daysSince(NOW, BEFORE)).toBe(0);
    expect(daysSince(null, NOW)).toBeNull();
  });
});

describe('máquina de estados', () => {
  it('puxar: dá responsável, passa a em andamento e guarda quando entrou', () => {
    const result = applyAction(item(), { type: 'claim' }, ana, NOW);
    expect(result).toMatchObject({
      ok: true,
      patch: { assigneeId: 'u-ana', status: 'IN_PROGRESS', queuedAt: BEFORE, claimedAt: NOW },
      event: { kind: 'puxado', toValue: 'u-ana', actorId: 'u-ana' },
    });
  });

  it('puxar o que já tem responsável é conflito; fora da área, recusa', () => {
    expect(applyAction(item({ assigneeId: 'u-x' }), { type: 'claim' }, ana, NOW)).toMatchObject({
      ok: false,
      code: 'ITEM_JA_PUXADO',
    });
    expect(applyAction(item(), { type: 'claim' }, outro, NOW)).toMatchObject({
      ok: false,
      code: 'FORA_DA_AREA',
    });
  });

  it('devolve quem está com o item ou a gestão; a espera recomeça', () => {
    const taken = item({ assigneeId: 'u-ana', status: 'IN_PROGRESS', claimedAt: BEFORE });
    expect(applyAction(taken, { type: 'release' }, outro, NOW)).toMatchObject({
      ok: false,
      code: 'NAO_E_RESPONSAVEL',
    });
    expect(applyAction(taken, { type: 'release' }, gestor, NOW)).toMatchObject({
      ok: true,
      patch: { assigneeId: null, status: 'OPEN', queuedAt: NOW, claimedAt: null },
      event: { kind: 'devolvido', fromValue: 'u-ana' },
    });
  });

  it('aguardar terceiro pede o motivo e volta para em andamento', () => {
    const taken = item({ assigneeId: 'u-ana', status: 'IN_PROGRESS' });
    expect(applyAction(taken, { type: 'wait', comment: ' ' }, ana, NOW)).toMatchObject({
      code: 'COMENTARIO_OBRIGATORIO',
    });
    expect(
      applyAction(taken, { type: 'wait', comment: 'Aguardando o administrador' }, ana, NOW),
    ).toMatchObject({ ok: true, patch: { status: 'WAITING' }, event: { kind: 'aguardando' } });
    expect(
      applyAction(item({ assigneeId: 'u-ana', status: 'WAITING' }), { type: 'resume' }, ana, NOW),
    ).toMatchObject({ ok: true, patch: { status: 'IN_PROGRESS' } });
  });

  it('resolver pede o item puxado e fecha com a data', () => {
    expect(applyAction(item(), { type: 'resolve' }, ana, NOW)).toMatchObject({
      code: 'TRANSICAO_INVALIDA',
    });
    expect(
      applyAction(
        item({ assigneeId: 'u-ana', status: 'IN_PROGRESS' }),
        { type: 'resolve', comment: 'ok' },
        ana,
        NOW,
      ),
    ).toMatchObject({
      ok: true,
      patch: { status: 'RESOLVED', closedAt: NOW },
      event: { kind: 'resolvido' },
    });
  });

  it('cancelar pede motivo; cancela a gestão ou quem criou o item de pessoa', () => {
    expect(applyAction(item(), { type: 'cancel', comment: 'duplicado' }, ana, NOW)).toMatchObject({
      code: 'SEM_PERMISSAO',
    });
    expect(
      applyAction(
        item(),
        { type: 'cancel', comment: 'duplicado' },
        { ...ana, userId: 'u-criador' },
        NOW,
      ),
    ).toMatchObject({ ok: true, patch: { status: 'CANCELED' } });
    expect(applyAction(item(), { type: 'cancel', comment: '' }, gestor, NOW)).toMatchObject({
      code: 'COMENTARIO_OBRIGATORIO',
    });
  });

  it('reabrir: só a gestão, com motivo, e o item volta para a fila', () => {
    const done = item({ status: 'RESOLVED', assigneeId: 'u-ana' });
    expect(applyAction(done, { type: 'reopen', comment: 'voltou' }, ana, NOW)).toMatchObject({
      code: 'SEM_PERMISSAO',
    });
    expect(applyAction(done, { type: 'reopen', comment: 'voltou' }, gestor, NOW)).toMatchObject({
      ok: true,
      patch: { status: 'OPEN', assigneeId: null, queuedAt: NOW, closedAt: null },
      event: { kind: 'reaberto', fromValue: 'RESOLVED', toValue: 'OPEN' },
    });
  });

  it('mudar de área volta o item para a fila nova e fica registrado', () => {
    expect(
      applyAction(
        item({ assigneeId: 'u-ana', status: 'IN_PROGRESS' }),
        { type: 'move', areaSlug: 'analise' },
        ana,
        NOW,
      ),
    ).toMatchObject({
      ok: true,
      patch: { areaSlug: 'analise', assigneeId: null, status: 'OPEN', queuedAt: NOW },
      event: { kind: 'area_alterada', fromValue: 'backoffice', toValue: 'analise' },
    });
  });

  it('a esteira não se conclui, cancela nem muda de área pela fila (regra 15)', () => {
    const fromPipeline = item({ origin: 'esteira', assigneeId: 'u-ana', status: 'IN_PROGRESS' });
    for (const action of [
      { type: 'resolve' as const },
      { type: 'cancel' as const, comment: 'x' },
      { type: 'move' as const, areaSlug: 'gestao' },
    ]) {
      expect(applyAction(fromPipeline, action, gestor, NOW)).toMatchObject({
        code: 'ITEM_DA_ESTEIRA',
      });
    }
    expect(applyAction(fromPipeline, { type: 'release' }, ana, NOW)).toMatchObject({ ok: true });
  });
});

describe('item da agenda (pacote atividades)', () => {
  const agenda = item({ origin: 'agenda', assigneeId: 'u-ana', status: 'IN_PROGRESS' });

  it('só anda pela obrigação: não se resolve, cancela nem muda de área na fila', () => {
    for (const action of [
      { type: 'resolve' },
      { type: 'cancel', comment: 'não precisa' },
      { type: 'move', areaSlug: 'gestao' },
    ] as const) {
      expect(applyAction(agenda, action, gestor, NOW)).toMatchObject({
        ok: false,
        code: 'ITEM_DA_AGENDA',
      });
    }
  });

  it('puxar e devolver continuam valendo', () => {
    expect(applyAction(agenda, { type: 'release' }, ana, NOW)).toMatchObject({ ok: true });
  });
});

describe('atividade de fundo em estruturação (17/11/2026)', () => {
  const structuring = item({ origin: 'estruturacao', assigneeId: 'u-ana', status: 'IN_PROGRESS' });

  it('só anda pelo checklist do fundo: não se resolve, cancela nem muda de área na fila', () => {
    for (const action of [
      { type: 'resolve' },
      { type: 'cancel', comment: 'não precisa' },
      { type: 'move', areaSlug: 'gestao' },
    ] as const) {
      expect(applyAction(structuring, action, gestor, NOW)).toMatchObject({
        ok: false,
        code: 'ITEM_DA_ESTRUTURACAO',
      });
    }
  });
});

describe('oportunidade de fundo entregue a uma fila (7/12/2026)', () => {
  const opportunity = item({ origin: 'oportunidade', status: 'OPEN', areaSlug: 'analise' });

  it('só anda pelo funil: não se resolve, cancela nem muda de área na fila', () => {
    for (const action of [
      { type: 'resolve' },
      { type: 'cancel', comment: 'não precisa' },
      { type: 'move', areaSlug: 'gestao' },
    ] as const) {
      expect(applyAction(opportunity, action, gestor, NOW)).toMatchObject({
        ok: false,
        code: 'ITEM_DA_OPORTUNIDADE',
      });
    }
  });

  it('quem é da área puxa, e passa a responder pela oportunidade', () => {
    const analista = { ...ana, areas: ['analise'] };
    expect(applyAction(opportunity, { type: 'claim' }, analista, NOW)).toMatchObject({
      ok: true,
      patch: { assigneeId: analista.userId, status: 'IN_PROGRESS' },
    });
  });
});

describe('delegar (pacote atividades)', () => {
  const comAna = item({ assigneeId: 'u-ana', status: 'IN_PROGRESS', claimedAt: BEFORE });
  const paraBia = { type: 'assign', assigneeId: 'u-bia', targetAreas: ['backoffice'] } as const;

  it('quem está com o item delega a alguém da área; a pessoa nova pega agora', () => {
    expect(applyAction(comAna, paraBia, ana, NOW)).toMatchObject({
      ok: true,
      patch: { assigneeId: 'u-bia', status: 'IN_PROGRESS', claimedAt: NOW, queuedAt: BEFORE },
      event: { kind: 'atribuido', fromValue: 'u-ana', toValue: 'u-bia' },
    });
  });

  it('fora da área do item, só a gestão ou o administrador', () => {
    const fora = { ...paraBia, targetAreas: ['analise'] };
    expect(applyAction(comAna, fora, ana, NOW)).toMatchObject({ ok: false, code: 'FORA_DA_AREA' });
    expect(applyAction(comAna, fora, gestor, NOW)).toMatchObject({ ok: true });
  });

  it('quem não está com o item, não criou e não é da área não delega', () => {
    expect(applyAction(comAna, paraBia, outro, NOW)).toMatchObject({
      ok: false,
      code: 'NAO_E_RESPONSAVEL',
    });
    expect(applyAction(item(), paraBia, outro, NOW)).toMatchObject({
      ok: false,
      code: 'NAO_E_RESPONSAVEL',
    });
  });

  it('da fila, delega quem poderia puxar; quem criou delega a tarefa sem área', () => {
    expect(applyAction(item(), paraBia, ana, NOW)).toMatchObject({ ok: true });
    const semArea = item({ areaSlug: null, createdBy: 'u-outro', queuedAt: null });
    expect(applyAction(semArea, { ...paraBia, targetAreas: [] }, outro, NOW)).toMatchObject({
      ok: true,
      patch: { assigneeId: 'u-bia', claimedAt: NOW, queuedAt: null },
    });
  });

  it('a mesma pessoa e o item fechado são recusados', () => {
    expect(applyAction(comAna, { ...paraBia, assigneeId: 'u-ana' }, gestor, NOW)).toMatchObject({
      ok: false,
      code: 'MESMA_PESSOA',
    });
    expect(applyAction(item({ status: 'RESOLVED' }), paraBia, gestor, NOW)).toMatchObject({
      ok: false,
      code: 'ITEM_FECHADO',
    });
  });
});

describe('documentos da tarefa (27/11/2026)', () => {
  const doc = {
    origin: 'cadastro' as const,
    areaSlug: 'backoffice',
    assigneeId: null as string | null,
    createdBy: null as string | null,
  };

  it('anexa quem é da área, a gestão e o administrador', () => {
    expect(canManageDocuments(doc, ana)).toBe(true);
    expect(canManageDocuments(doc, gestor)).toBe(true);
    expect(
      canManageDocuments(doc, { userId: 'u', permissions: ['Administrador'], areas: [] }),
    ).toBe(true);
  });

  it('anexa quem está com a tarefa e quem a criou, mesmo fora da área', () => {
    const outraArea = { ...ana, areas: ['monitoramento'] };
    expect(canManageDocuments({ ...doc, assigneeId: 'u-ana' }, outraArea)).toBe(true);
    expect(canManageDocuments({ ...doc, origin: 'pessoa', createdBy: 'u-ana' }, outraArea)).toBe(
      true,
    );
  });

  it('quem não tem relação com a tarefa não anexa', () => {
    expect(canManageDocuments(doc, outro)).toBe(false);
    // O criador só vale para tarefa de pessoa: numa pendência de dado, não.
    expect(canManageDocuments({ ...doc, createdBy: 'u-outro' }, { ...outro, areas: [] })).toBe(
      false,
    );
  });

  it('retira quem anexou o documento, além de quem pode anexar', () => {
    expect(canWithdrawDocument(doc, outro, 'u-outro')).toBe(true);
    expect(canWithdrawDocument(doc, outro, 'u-ana')).toBe(false);
    expect(canWithdrawDocument(doc, outro, null)).toBe(false);
    expect(canWithdrawDocument(doc, ana, 'u-outro')).toBe(true);
  });
});

describe('atribuição da tarefa criada à mão (27/11/2026)', () => {
  const dest = (over: Partial<Parameters<typeof taskDestinationProblem>[0]> = {}) =>
    taskDestinationProblem({ areaSlug: null, mine: false, assigneeId: null, ...over });

  it('para mim, na fila de uma área e para um usuário valem', () => {
    expect(dest({ mine: true })).toBeNull();
    expect(dest({ areaSlug: 'analise' })).toBeNull();
    expect(dest({ areaSlug: 'analise', mine: true })).toBeNull();
    expect(dest({ assigneeId: 'u-bia' })).toBeNull();
  });

  it('sem destino nenhum, a tarefa não tem dono', () => {
    expect(dest()).toMatchObject({ code: 'TAREFA_SEM_DONO' });
  });

  it('o usuário não se mistura com a fila nem com "para mim"', () => {
    expect(dest({ assigneeId: 'u-bia', areaSlug: 'analise' })).toMatchObject({
      code: 'ATRIBUICAO_AMBIGUA',
    });
    expect(dest({ assigneeId: 'u-bia', mine: true })).toMatchObject({
      code: 'ATRIBUICAO_AMBIGUA',
    });
  });
});

describe('etiquetas de mesa (26/11/2026)', () => {
  const tag = (deskSlugs: string[]) => ({ type: 'tag' as const, deskSlugs });
  const withDesk = item({ areaSlug: 'monitoramento', deskSlugs: ['credito'], assigneeId: 'u-ana' });

  it('troca as etiquetas, sem mudar a área nem o responsável, e registra o evento', () => {
    const result = applyAction(withDesk, tag(['credito', 'real-estate']), ana, NOW);
    expect(result).toMatchObject({
      ok: true,
      patch: { deskSlugs: ['credito', 'real-estate'] },
      event: { kind: 'mesas_alteradas', fromValue: 'credito', toValue: 'credito,real-estate' },
    });
    // A mesa é só etiqueta: a fila e o responsável não mudam.
    expect(result.ok && 'areaSlug' in result.patch).toBe(false);
    expect(result.ok && 'assigneeId' in result.patch).toBe(false);
  });

  it('lista vazia tira todas, e o evento não carrega texto vazio', () => {
    expect(applyAction(withDesk, tag([]), ana, NOW)).toMatchObject({
      ok: true,
      patch: { deskSlugs: [] },
      event: { fromValue: 'credito', toValue: null },
    });
  });

  it('a mesma lista, em qualquer ordem ou repetida, não é mudança', () => {
    const two = item({ deskSlugs: ['credito', 'real-estate'] });
    expect(applyAction(two, tag(['real-estate', 'credito', 'credito']), gestor, NOW)).toMatchObject(
      {
        ok: false,
        code: 'SEM_MUDANCA',
      },
    );
  });

  it('quem etiqueta: o responsável, o criador, quem é da área, a gestão; os outros não', () => {
    const open = item({ areaSlug: 'monitoramento', createdBy: 'u-criador' });
    const fromArea: QueueActor = {
      userId: 'u-m',
      permissions: ['Operações'],
      areas: ['monitoramento'],
    };
    expect(applyAction(open, tag(['credito']), fromArea, NOW).ok).toBe(true);
    expect(applyAction(open, tag(['credito']), gestor, NOW).ok).toBe(true);
    expect(
      applyAction(open, tag(['credito']), { ...ana, userId: 'u-criador', areas: [] }, NOW).ok,
    ).toBe(true);
    expect(applyAction(open, tag(['credito']), ana, NOW)).toMatchObject({
      ok: false,
      code: 'SEM_PERMISSAO',
    });
  });

  it('item fechado não se etiqueta', () => {
    expect(applyAction(item({ status: 'RESOLVED' }), tag(['credito']), gestor, NOW)).toMatchObject({
      ok: false,
      code: 'ITEM_FECHADO',
    });
  });

  it('a atividade da esteira aceita etiqueta: só resolver, cancelar e mover são bloqueados', () => {
    expect(applyAction(item({ origin: 'esteira' }), tag(['credito']), gestor, NOW).ok).toBe(true);
  });
});

describe('faixa do prazo (quadro de Minhas tarefas)', () => {
  it('atrasado, hoje, próximos 5 dias úteis, depois e sem prazo', () => {
    // 27/10/2026 é terça; 5 dias úteis depois é 04/11 (02/11 é Finados).
    expect(dueBucket('2026-10-26', '2026-10-27')).toBe('atrasado');
    expect(dueBucket('2026-10-27', '2026-10-27')).toBe('hoje');
    expect(dueBucket('2026-11-04', '2026-10-27')).toBe('proximos_dias');
    expect(dueBucket('2026-11-05', '2026-10-27')).toBe('depois');
    expect(dueBucket(null, '2026-10-27')).toBe('sem_prazo');
  });
});
