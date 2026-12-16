import { describe, expect, it } from 'vitest';

import type { QueueItem, QueueSummary } from '../../schemas/queue.schemas';
import { groupByPerson, NO_OWNER_LABEL, summarizeAreas, widthPercent } from '../../utils/teamBoard';

function item(
  id: string,
  owner: { id: string; nome: string } | null,
  band: QueueItem['faixa_prazo']
): QueueItem {
  return {
    id,
    codigo: 1,
    origem: 'manual',
    tipo: 'tarefa',
    titulo: id,
    descricao: null,
    area: 'backoffice',
    area_nome: 'Backoffice',
    qtd_documentos: 0,
    responsavel: owner,
    situacao: 'aberto',
    prioridade: 'media',
    prazo: null,
    atrasado: band === 'atrasado',
    faixa_prazo: band,
    na_fila_desde: null,
    puxado_em: null,
    espera_dias: null,
    assunto: { tipo: null, id: null, rotulo: null },
    fundo_id: null,
    gestora: null,
    detalhes: {},
    onde_resolver: null,
    recorrencia: null,
    criado_por: null,
    criado_em: '2026-11-01T00:00:00Z',
    fechado_em: null,
  };
}

const ana = { id: 'a', nome: 'Ana' };
const bia = { id: 'b', nome: 'Bia' };

describe('groupByPerson', () => {
  it('agrupa por responsável e conta por faixa de prazo', () => {
    const [first] = groupByPerson([
      item('1', ana, 'atrasado'),
      item('2', ana, 'hoje'),
      item('3', ana, 'hoje'),
    ]);
    expect(first.total).toBe(3);
    expect(first.overdue).toBe(1);
    expect(first.bands).toEqual({
      atrasado: 1,
      hoje: 2,
      proximos_dias: 0,
      depois: 0,
      sem_prazo: 0,
    });
  });

  it('põe item sem responsável em "Na fila, sem dono"', () => {
    const [only] = groupByPerson([item('1', null, 'sem_prazo')]);
    expect(only.name).toBe(NO_OWNER_LABEL);
  });

  it('ordena por atrasados e depois por total', () => {
    const rows = groupByPerson([
      item('1', ana, 'depois'),
      item('2', ana, 'depois'),
      item('3', ana, 'depois'),
      item('4', bia, 'atrasado'),
      item('5', null, 'hoje'),
      item('6', null, 'hoje'),
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Bia', 'Ana', NO_OWNER_LABEL]);
  });

  it('devolve lista vazia sem itens', () => {
    expect(groupByPerson([])).toEqual([]);
  });
});

function area(over: Partial<QueueSummary>): QueueSummary {
  return {
    area: 'x',
    nome: 'X',
    na_fila: 0,
    com_alguem: 0,
    atrasados: 0,
    espera_max_dias: null,
    espera_media_dias: null,
    proximos: [],
    ...over,
  };
}

describe('summarizeAreas', () => {
  it('soma as contagens e pega a maior espera', () => {
    const totals = summarizeAreas([
      area({ na_fila: 3, com_alguem: 2, atrasados: 1, espera_max_dias: 4 }),
      area({ na_fila: 1, com_alguem: 0, atrasados: 2, espera_max_dias: 9 }),
      area({ espera_max_dias: null }),
    ]);
    expect(totals).toEqual({ open: 6, queued: 4, withSomeone: 2, overdue: 3, maxWaitDays: 9 });
  });

  it('deixa a espera nula quando nenhuma área informa', () => {
    expect(summarizeAreas([area({ na_fila: 1 })]).maxWaitDays).toBeNull();
  });
});

describe('widthPercent', () => {
  it('é proporcional à escala e limitado a 100', () => {
    expect(widthPercent(5, 10)).toBe(50);
    expect(widthPercent(20, 10)).toBe(100);
    expect(widthPercent(0, 10)).toBe(0);
    expect(widthPercent(3, 0)).toBe(0);
  });
});
