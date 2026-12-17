import { describe, expect, it } from 'vitest';

import type { AgendaOverview, Occurrence, SeriesRow } from '../../schemas/agenda.schemas';
import { filterAgenda, filterSeries, parseKind } from '../../utils/subjectFilter';

const subject = (tipo: 'fundo' | 'gestora' | 'ativo') => ({ tipo, id: `${tipo}-1`, nome: tipo });
const occurrence = (id: string, tipo: 'fundo' | 'gestora' | 'ativo') =>
  ({ id, obrigacao: { sujeito: subject(tipo) } }) as unknown as Occurrence;
const series = (id: string, tipo: 'fundo' | 'gestora' | 'ativo') =>
  ({ id, sujeito: subject(tipo) }) as unknown as SeriesRow;

const agenda = {
  hoje: '2026-12-17',
  ocorrencias: [occurrence('a', 'fundo'), occurrence('b', 'gestora'), occurrence('c', 'ativo')],
  contratos: [{ id: 'k1' }],
  liquidacoes: [{ id: 'l1' }],
} as unknown as AgendaOverview;

describe('filtro por tipo de sujeito na Agenda da casa', () => {
  it('sem filtro, tudo como veio', () => {
    expect(filterAgenda(agenda, null)).toBe(agenda);
    expect(filterSeries([series('s1', 'fundo'), series('s2', 'ativo')], null)).toHaveLength(2);
  });

  it('fundos: só os vencimentos de fundo, e mantém contratos e liquidações', () => {
    const view = filterAgenda(agenda, 'fundo');
    expect(view.ocorrencias.map((o) => o.id)).toEqual(['a']);
    expect(view.contratos).toHaveLength(1);
    expect(view.liquidacoes).toHaveLength(1);
  });

  it('gestoras e ativos: só os vencimentos do tipo, sem contratos nem liquidações', () => {
    const managers = filterAgenda(agenda, 'gestora');
    expect(managers.ocorrencias.map((o) => o.id)).toEqual(['b']);
    expect(managers.contratos).toEqual([]);
    expect(managers.liquidacoes).toEqual([]);
    expect(filterAgenda(agenda, 'ativo').ocorrencias.map((o) => o.id)).toEqual(['c']);
  });

  it('os eventos cadastrados seguem o mesmo filtro', () => {
    const rows = [series('s1', 'fundo'), series('s2', 'gestora'), series('s3', 'gestora')];
    expect(filterSeries(rows, 'gestora').map((r) => r.id)).toEqual(['s2', 's3']);
    expect(filterSeries(rows, 'ativo')).toEqual([]);
  });

  it('o tipo da URL: só os três valem', () => {
    expect(parseKind('gestora')).toBe('gestora');
    expect(parseKind('fundos')).toBeNull();
    expect(parseKind(null)).toBeNull();
  });
});
