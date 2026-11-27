import { describe, expect, it } from 'vitest';

import type { Alert } from '../../schemas/alert.schemas';
import { addRead, parseReadIds, pruneRead, toNotifications } from '../../utils/readAlerts';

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
