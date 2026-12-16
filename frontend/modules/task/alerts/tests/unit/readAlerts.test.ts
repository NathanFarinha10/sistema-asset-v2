import { describe, expect, it } from 'vitest';

import type { Alert } from '../../schemas/alert.schemas';
import {
  addRead,
  parseReadIds,
  pruneRead,
  readIdsToClear,
  toNotifications,
} from '../../utils/readAlerts';

const alert = (over: Partial<Alert> = {}): Alert => ({
  id: 'item:1:vence_hoje',
  tipo: 'tarefa',
  motivo: 'vence_hoje',
  gravidade: 'alta',
  titulo: 'Enviar o informe',
  detalhe: 'Vence hoje · Sua tarefa',
  link: '/atividades?item=1',
  prazo: '2026-11-27',
  em: '2026-11-20T10:00:00.000Z',
  ...over,
});

describe('o lido guardado no navegador', () => {
  it('lê a lista de ids e trata o que está fora do formato como vazio', () => {
    expect(parseReadIds('["a","b"]')).toEqual(['a', 'b']);
    expect(parseReadIds(null)).toEqual([]);
    expect(parseReadIds('')).toEqual([]);
    expect(parseReadIds('não é json')).toEqual([]);
    expect(parseReadIds('{"a":1}')).toEqual([]);
    expect(parseReadIds('[1,2]')).toEqual([]);
  });

  it('guarda só o que ainda é alerta', () => {
    expect(pruneRead(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual(['b', 'c']);
    expect(pruneRead(['a'], [])).toEqual([]);
  });

  it('acrescenta sem repetir', () => {
    expect(addRead(['a'], ['a', 'b'])).toEqual(['a', 'b']);
  });
});

describe('alertas no sino', () => {
  it('traz a categoria em palavras e o lido de cada um', () => {
    const items = toNotifications(
      [
        alert(),
        alert({ id: 'evento:2:atrasada', tipo: 'evento', gravidade: 'baixa' }),
        alert({ id: 'aprovacao:3', tipo: 'aprovacao', gravidade: 'media' }),
      ],
      ['evento:2:atrasada']
    );
    expect(items.map((i) => [i.kind, i.read, i.severity])).toEqual([
      ['Tarefa', false, 'alta'],
      ['Evento', true, 'baixa'],
      ['Aprovação', false, 'media'],
    ]);
    expect(items[0]).toMatchObject({
      title: 'Enviar o informe',
      detail: 'Vence hoje · Sua tarefa',
      href: '/atividades?item=1',
    });
  });

  it('o alerta que mudou de estado volta a ser novo (outro id)', () => {
    const [lido] = toNotifications([alert({ id: 'item:1:vence_hoje' })], ['item:1:vence_hoje']);
    const [novo] = toNotifications([alert({ id: 'item:1:atrasada' })], ['item:1:vence_hoje']);
    expect(lido.read).toBe(true);
    expect(novo.read).toBe(false);
  });
});

describe('lembrete no sino', () => {
  const reminder = alert({
    id: 'lembrete:r1',
    tipo: 'lembrete',
    motivo: 'lembrete',
    gravidade: 'media',
    lembrete: 'r1',
    lido: false,
  });

  it('traz as ações de adiar e dispensar, e só o lembrete as tem', () => {
    const [withActions, plain] = toNotifications([reminder, alert()], [], []);
    expect(withActions.kind).toBe('Lembrete');
    expect(withActions.actions?.map((action) => action.id)).toEqual(['adiar', 'dispensar']);
    expect(plain.actions).toBeUndefined();
  });

  it('o lido do servidor vale em qualquer navegador, sem depender do guardado', () => {
    const [unread] = toNotifications([reminder], [], []);
    const [read] = toNotifications([{ ...reminder, lido: true }], [], []);
    expect(unread.read).toBe(false);
    expect(read.read).toBe(true);
  });
});

describe('limpar os lidos', () => {
  const a = alert({ id: 'a' });
  const b = alert({ id: 'b' });
  const c = alert({ id: 'c' });

  it('escolhe só os lidos que ainda estão na lista e não foram limpos', () => {
    expect(readIdsToClear([a, b, c], ['a', 'c', 'sumiu'])).toEqual(['a', 'c']);
    expect(readIdsToClear([a, b, c], ['a', 'c'], ['a'])).toEqual(['c']);
    expect(readIdsToClear([a, b, c], [])).toEqual([]);
  });

  it('o limpo sai da lista e da contagem', () => {
    const items = toNotifications([a, b, c], ['a', 'b'], ['a']);
    expect(items.map((i) => i.id)).toEqual(['b', 'c']);
    expect(items.filter((i) => !i.read)).toHaveLength(1);
  });

  it('o alerta limpo que mudou de estado volta como novo', () => {
    const items = toNotifications(
      [alert({ id: 'item:1:atrasada' })],
      ['item:1:vence_hoje'],
      ['item:1:vence_hoje']
    );
    expect(items).toHaveLength(1);
    expect(items[0].read).toBe(false);
  });

  it('o que se resolveu sai do guardado dos limpos', () => {
    expect(pruneRead(['a', 'x'], ['a', 'b'])).toEqual(['a']);
  });
});
