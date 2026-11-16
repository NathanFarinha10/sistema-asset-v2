import { describe, expect, it } from 'vitest';

import { countOverdue, groupByStage, STAGE_ORDER } from '../../utils/pipelineSnapshot';

type Late = boolean | null;

function op(id: string, stage: string | null, valor: number, late: Late = false) {
  return {
    id,
    etapa_atual: stage,
    etapa_atual_nome: stage,
    valor,
    atividade: late === null ? null : { atrasada: late },
  };
}

describe('groupByStage', () => {
  it('cria uma coluna por etapa, na ordem da esteira, mesmo vazia', () => {
    const columns = groupByStage([]);
    expect(columns.map((c) => c.id)).toEqual(STAGE_ORDER.map((s) => s.id));
    expect(columns.every((c) => c.items.length === 0 && c.total === 0)).toBe(true);
  });

  it('conta, soma o valor e conta atrasadas por etapa', () => {
    const columns = groupByStage([
      op('1', 'analise', 100),
      op('2', 'analise', 50, true),
      op('3', 'ordem', 10, null),
    ]);
    const analysis = columns.find((c) => c.id === 'analise');
    expect(analysis?.items).toHaveLength(2);
    expect(analysis?.total).toBe(150);
    expect(analysis?.overdue).toBe(1);
    expect(columns.find((c) => c.id === 'ordem')?.total).toBe(10);
  });

  it('põe etapa desconhecida e operação sem etapa no fim', () => {
    const columns = groupByStage([op('1', null, 5), op('2', 'nova', 7)]);
    expect(columns.slice(-2).map((c) => c.id)).toEqual(['sem_etapa', 'nova']);
  });
});

describe('countOverdue', () => {
  it('conta só as de atividade atrasada', () => {
    const rows = [op('1', 'analise', 1, true), op('2', 'analise', 1), op('3', null, 1, null)];
    expect(countOverdue(rows)).toBe(1);
  });
});
