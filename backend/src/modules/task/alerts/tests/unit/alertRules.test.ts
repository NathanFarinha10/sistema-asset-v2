import { describe, expect, it } from 'vitest';

import {
  decidedApprovalAlert,
  dueState,
  occurrenceAlert,
  pendingApprovalAlert,
  reminderAlert,
  sortAlerts,
  taskAlert,
  type TaskRow,
} from '../../utils/alertRules';

const TODAY = '2026-11-27';
const SOON = '2026-12-04';
const ME = 'user-me';

const task = (over: Partial<TaskRow> = {}): TaskRow => ({
  id: 't1',
  origin: 'pessoa',
  title: 'Enviar o informe',
  status: 'IN_PROGRESS',
  assigneeId: ME,
  createdBy: 'outra',
  dueDate: TODAY,
  createdAt: new Date('2026-11-20T10:00:00Z'),
  ...over,
});

describe('onde está o prazo', () => {
  it('separa vencido, hoje, chegando e longe', () => {
    expect(dueState('2026-11-26', TODAY, SOON)).toBe('atrasada');
    expect(dueState(TODAY, TODAY, SOON)).toBe('vence_hoje');
    expect(dueState('2026-12-04', TODAY, SOON)).toBe('vence_em_breve');
    expect(dueState('2026-12-05', TODAY, SOON)).toBeNull();
    expect(dueState(null, TODAY, SOON)).toBeNull();
  });
});

describe('alerta de tarefa', () => {
  it('avisa a tarefa da pessoa que vence hoje, com gravidade alta', () => {
    const alert = taskAlert(task(), ME, TODAY, SOON);
    expect(alert).toMatchObject({
      id: 'item:t1:vence_hoje',
      tipo: 'tarefa',
      motivo: 'vence_hoje',
      gravidade: 'alta',
      link: '/atividades?item=t1',
    });
    expect(alert?.detalhe).toBe('Vence hoje · Sua tarefa');
  });

  it('avisa a tarefa atrasada com a data em que venceu', () => {
    const alert = taskAlert(task({ dueDate: '2026-11-25' }), ME, TODAY, SOON);
    expect(alert?.motivo).toBe('atrasada');
    expect(alert?.detalhe).toBe('Venceu em 25/11 · Sua tarefa');
  });

  it('avisa a tarefa que a pessoa criou e passou a outra, sem ser dela', () => {
    const alert = taskAlert(task({ assigneeId: 'outra', createdBy: ME }), ME, TODAY, SOON);
    expect(alert?.detalhe).toBe('Vence hoje · Criada por você');
  });

  it('a pendência automática leva o nome de quem carregou o arquivo, mas só avisa se estiver com ele', () => {
    const automatic = task({ origin: 'ingestao', assigneeId: null, createdBy: ME });
    expect(taskAlert(automatic, ME, TODAY, SOON)).toBeNull();
    expect(taskAlert({ ...automatic, assigneeId: ME }, ME, TODAY, SOON)?.detalhe).toBe(
      'Vence hoje · Sua tarefa',
    );
  });

  it('não avisa o que não é da pessoa, nem fechado, nem sem prazo ou longe', () => {
    expect(
      taskAlert(task({ assigneeId: 'outra', createdBy: 'outra' }), ME, TODAY, SOON),
    ).toBeNull();
    expect(taskAlert(task({ status: 'DONE' }), ME, TODAY, SOON)).toBeNull();
    expect(taskAlert(task({ status: 'CANCELLED' }), ME, TODAY, SOON)).toBeNull();
    expect(taskAlert(task({ dueDate: null }), ME, TODAY, SOON)).toBeNull();
    expect(taskAlert(task({ dueDate: '2026-12-30' }), ME, TODAY, SOON)).toBeNull();
  });

  it('a tarefa aguardando terceiro continua avisando o prazo', () => {
    expect(taskAlert(task({ status: 'WAITING' }), ME, TODAY, SOON)?.motivo).toBe('vence_hoje');
  });

  it('o vencimento da Agenda que virou tarefa é alerta de evento', () => {
    const alert = taskAlert(task({ origin: 'agenda' }), ME, TODAY, SOON);
    expect(alert?.tipo).toBe('evento');
    expect(alert?.detalhe).toBe('Vence hoje · Com você');
  });

  it('o alerta muda de id quando o estado muda, e volta a ser novo', () => {
    const hoje = taskAlert(task(), ME, TODAY, SOON);
    const atrasada = taskAlert(task(), ME, '2026-11-30', '2026-12-07');
    expect(hoje?.id).not.toBe(atrasada?.id);
  });
});

describe('alerta de evento da Agenda', () => {
  const occurrence = {
    id: 'o1',
    seriesTitle: 'Informe mensal',
    status: 'pendente',
    dueDate: '2026-12-01',
    createdAt: new Date('2026-11-01T00:00:00Z'),
  };

  it('avisa o vencimento próximo do evento que a pessoa criou', () => {
    const alert = occurrenceAlert(occurrence, TODAY, SOON);
    expect(alert).toMatchObject({
      id: 'evento:o1:vence_em_breve',
      tipo: 'evento',
      gravidade: 'baixa',
      link: '/atividades/agenda?mes=2026-12&ocorrencia=o1',
    });
    expect(alert?.detalhe).toBe('Vence em 01/12 · Evento criado por você');
  });

  it('não avisa o que já foi cumprido ou cancelado', () => {
    expect(occurrenceAlert({ ...occurrence, status: 'cumprida' }, TODAY, SOON)).toBeNull();
    expect(occurrenceAlert({ ...occurrence, status: 'cancelada' }, TODAY, SOON)).toBeNull();
  });
});

describe('alerta de aprovação', () => {
  it('o pedido que espera a decisão da pessoa leva a aprovações', () => {
    const alert = pendingApprovalAlert({
      id: 'a1',
      kindLabel: 'Estorno',
      subjectLabel: 'Boleta 12',
      requestedByName: 'Ana',
      requestedAt: new Date('2026-11-26T12:00:00Z'),
    });
    expect(alert).toMatchObject({
      id: 'aprovacao:a1',
      motivo: 'aguarda_voce',
      gravidade: 'media',
      link: '/atividades/aprovacoes?id=a1',
      titulo: 'Estorno: Boleta 12',
    });
    expect(alert.detalhe).toBe('Aguardando a sua aprovação · pedido por Ana');
  });

  it('o pedido devolvido pede ação de quem pediu; o aprovado é só aviso', () => {
    const base = {
      id: 'a2',
      kindLabel: 'Estorno',
      subjectLabel: 'Boleta 12',
      decidedByName: 'Bia',
      decidedAt: new Date('2026-11-27T09:00:00Z'),
    };
    const returned = decidedApprovalAlert({ ...base, status: 'devolvido' });
    const approved = decidedApprovalAlert({ ...base, status: 'aprovado' });
    expect(returned?.gravidade).toBe('media');
    expect(returned?.detalhe).toBe('Seu pedido foi devolvido por Bia');
    expect(approved?.gravidade).toBe('baixa');
    expect(decidedApprovalAlert({ ...base, status: 'pendente' })).toBeNull();
  });
});

describe('alerta de lembrete', () => {
  const reminder = {
    id: 'r1',
    itemId: 't1',
    itemTitle: 'Enviar o informe',
    dueDate: '2026-12-01' as string | null,
    summary: '2 dias úteis antes do prazo',
    note: null as string | null,
    triggerDay: '2026-11-27',
    read: false,
  };

  it('avisa com a regra e o prazo, com gravidade média enquanto o prazo não chegou', () => {
    const alert = reminderAlert(reminder, TODAY);
    expect(alert).toMatchObject({
      id: 'lembrete:r1',
      tipo: 'lembrete',
      motivo: 'lembrete',
      gravidade: 'media',
      link: '/atividades?item=t1',
      lembrete: 'r1',
      lido: false,
    });
    expect(alert.detalhe).toBe('Lembrete: 2 dias úteis antes do prazo · Vence em 01/12');
  });

  it('a nota de quem criou a regra aparece no lugar da frase da regra', () => {
    const alert = reminderAlert({ ...reminder, note: 'Confirmar o anexo com o jurídico' }, TODAY);
    expect(alert.detalhe).toBe('Lembrete: Confirmar o anexo com o jurídico · Vence em 01/12');
  });

  it('sobe para alta quando o prazo é hoje ou já passou', () => {
    expect(reminderAlert({ ...reminder, dueDate: TODAY }, TODAY)).toMatchObject({
      gravidade: 'alta',
      detalhe: 'Lembrete: 2 dias úteis antes do prazo · Vence hoje',
    });
    expect(reminderAlert({ ...reminder, dueDate: '2026-11-25' }, TODAY).detalhe).toContain(
      'Venceu em 25/11',
    );
  });

  it('a tarefa sem prazo ainda avisa (data fixa), sem gravidade alta', () => {
    const alert = reminderAlert({ ...reminder, dueDate: null }, TODAY);
    expect(alert.gravidade).toBe('media');
    expect(alert.detalhe).toContain('Sem prazo');
    expect(alert.prazo).toBeNull();
  });
});

describe('ordem dos alertas', () => {
  it('o mais grave primeiro; no empate, o prazo mais próximo', () => {
    const late = taskAlert(task({ id: 'a', dueDate: '2026-11-25' }), ME, TODAY, SOON);
    const today = taskAlert(task({ id: 'b', dueDate: TODAY }), ME, TODAY, SOON);
    const soon = taskAlert(task({ id: 'c', dueDate: '2026-12-02' }), ME, TODAY, SOON);
    const approval = pendingApprovalAlert({
      id: 'd',
      kindLabel: 'Estorno',
      subjectLabel: 'X',
      requestedByName: null,
      requestedAt: new Date('2026-11-27T00:00:00Z'),
    });
    const sorted = sortAlerts([soon!, approval, today!, late!]);
    expect(sorted.map((a) => a.id)).toEqual([
      'item:a:atrasada',
      'item:b:vence_hoje',
      'aprovacao:d',
      'item:c:vence_em_breve',
    ]);
  });
});
