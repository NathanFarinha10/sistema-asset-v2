import { describe, expect, it } from 'vitest';

import type { Timeline } from '../../schemas/equity.schemas';
import {
  activeAt,
  bookSpan,
  cycleBands,
  formatDeviation,
  formatMonthName,
  formatQuarter,
  ganttOf,
  lastAtOrBefore,
  monthIndex,
  nextMonth,
  previousMonth,
  sortedByStart,
} from '../../utils/bookView';

const timeline = (over: Partial<Timeline> = {}): Timeline => ({
  empreendimento_id: 'p',
  nome: 'Projeto',
  fatia: 100,
  fase: 'obras',
  inicio: null,
  fim: null,
  obra_inicio: null,
  obra_fim: null,
  obra_total: 0,
  obra_pct_hoje: null,
  lancamento: null,
  entrega: null,
  fim_de_obra: null,
  financiamento_inicio: null,
  financiamento_fim: null,
  financiamento_meses: 0,
  financiado: 0,
  amortizado: 0,
  desligamento: null,
  liberacao_fim: null,
  amortizacao_inicio: null,
  obra_prevista: [],
  obra_medida: [],
  obra_pct_medida: null,
  desvio_da_obra: null,
  ...over,
});

describe('meses do book', () => {
  it('anda de mês em mês, atravessando o ano', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(monthIndex('2028-03') - monthIndex('2027-03')).toBe(12);
  });

  it('o mês tem nome em maiúsculas e o payback se lê pelo trimestre', () => {
    expect(formatMonthName('2028-03')).toBe('MAR/2028');
    expect(formatMonthName('2028-03', true)).toBe('MAR/28');
    expect(formatMonthName(null)).toBe('—');
    expect(formatQuarter('2029-11')).toBe('4T 2029');
    expect(formatQuarter('2029-01')).toBe('1T 2029');
    expect(formatQuarter(null)).toBe('—');
  });

  it('o desvio leva sinal e unidade', () => {
    expect(formatDeviation(3.24)).toBe('+3,2 pp');
    expect(formatDeviation(-15)).toBe('−15,0 pp');
    expect(formatDeviation(0)).toBe('0,0 pp');
    expect(formatDeviation(null)).toBe('—');
  });
});

describe('cronograma do book', () => {
  const full = timeline({
    lancamento: '2026-01',
    obra_inicio: '2026-07',
    obra_fim: '2028-06',
    entrega: '2028-08',
    financiamento_inicio: '2026-09',
    liberacao_fim: '2028-05',
    amortizacao_inicio: '2028-09',
    desligamento: '2029-12',
  });

  it('desenha lançamento, obra, entrega e as duas linhas de crédito', () => {
    const { segments, credit } = ganttOf(full);
    expect(segments).toEqual([
      { kind: 'launch', from: '2026-01', to: '2026-06' },
      { kind: 'works', from: '2026-07', to: '2028-06' },
      { kind: 'delivery', from: '2028-08', to: '2028-08' },
    ]);
    expect(credit).toEqual([
      { kind: 'drawdown', from: '2026-09', to: '2028-05' },
      { kind: 'repayment', from: '2028-09', to: '2029-12' },
    ]);
  });

  it('o que a planilha não traz não vira barra', () => {
    expect(ganttOf(timeline())).toEqual({ segments: [], credit: [] });
    // Lançamento no mesmo mês do início da obra: não há faixa de lançamento.
    const { segments } = ganttOf(
      timeline({ lancamento: '2026-07', obra_inicio: '2026-07', obra_fim: '2027-01' })
    );
    expect(segments.map((s) => s.kind)).toEqual(['works']);
  });

  it('sem amortização lançada só há a liberação', () => {
    const { credit } = ganttOf(
      timeline({
        financiamento_inicio: '2026-09',
        financiamento_fim: '2027-02',
        liberacao_fim: null,
      })
    );
    expect(credit).toEqual([{ kind: 'drawdown', from: '2026-09', to: '2027-02' }]);
  });

  it('o desenho cobre o fluxo e todo o cronograma', () => {
    expect(bookSpan(['2026-03', '2027-01'], [full])).toEqual({ from: '2026-01', to: '2029-12' });
    expect(bookSpan([], [])).toBeNull();
  });

  it('o ciclo de obras vai do primeiro início ao último fim, e as entregas vêm logo depois', () => {
    const other = timeline({ obra_inicio: '2027-01', obra_fim: '2029-02', entrega: '2029-05' });
    expect(cycleBands([full, other])).toEqual({
      works: { from: '2026-07', to: '2029-02' },
      deliveries: { from: '2029-03', to: '2029-05' },
    });
    // Entregas todas dentro do ciclo de obras: não há faixa de entregas.
    const inside = timeline({ obra_inicio: '2026-01', obra_fim: '2028-01', entrega: '2027-06' });
    expect(cycleBands([inside]).deliveries).toBeNull();
    expect(cycleBands([])).toEqual({ works: null, deliveries: null });
  });

  it('os projetos se ordenam pelo início da obra, e quem não tem obra vai para o fim', () => {
    const a = timeline({ nome: 'A', obra_inicio: '2027-01' });
    const b = timeline({ nome: 'B', obra_inicio: '2026-01' });
    const c = timeline({ nome: 'C' });
    const d = timeline({ nome: 'D' });
    expect(sortedByStart([d, a, c, b]).map((t) => t.nome)).toEqual(['B', 'A', 'C', 'D']);
  });

  it('em cada mês se sabe quem está em obra e quem entrega', () => {
    const a = timeline({
      nome: 'A',
      obra_inicio: '2026-01',
      obra_fim: '2026-12',
      entrega: '2027-01',
    });
    const b = timeline({
      nome: 'B',
      obra_inicio: '2026-06',
      obra_fim: '2027-03',
      entrega: '2027-01',
    });
    expect(activeAt('2026-08', [a, b])).toEqual({ works: ['A', 'B'], deliveries: [] });
    expect(activeAt('2027-01', [a, b])).toEqual({ works: ['B'], deliveries: ['A', 'B'] });
    expect(activeAt('2025-01', [a, b])).toEqual({ works: [], deliveries: [] });
  });
});

describe('série por mês', () => {
  const series = [
    { mes: '2026-01', pct: 10 },
    { mes: '2026-03', pct: 30 },
  ];
  it('lê o último ponto até o mês, e nada antes do primeiro', () => {
    expect(lastAtOrBefore(series, '2026-02')?.pct).toBe(10);
    expect(lastAtOrBefore(series, '2026-03')?.pct).toBe(30);
    expect(lastAtOrBefore(series, '2030-01')?.pct).toBe(30);
    expect(lastAtOrBefore(series, '2025-12')).toBeNull();
  });
});
