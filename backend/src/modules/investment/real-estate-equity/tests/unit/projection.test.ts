import { describe, expect, it } from 'vitest';

import {
  averageTicket,
  computeProjection,
  consolidateProjection,
  outstandingCapital,
  type ProjectionRow,
} from '../../utils/projection';

const month = (ref: string, before: number | null, after: number | null): ProjectionRow => ({
  month: ref,
  beforeFinancing: before,
  afterFinancing: after,
});

describe('curva de caixa projetada', () => {
  it('acumula na ordem do calendário, não na ordem de entrada', () => {
    const { points } = computeProjection([
      month('2025-03', 300, 300),
      month('2025-01', -100, -100),
      month('2025-02', -50, -50),
    ]);
    expect(points.map((p) => p.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(points.map((p) => p.cumulativeBefore)).toEqual([-100, -150, 150]);
  });

  it('exposição máxima é o pior ponto da curva acumulada', () => {
    const { summary } = computeProjection([
      month('2025-01', -100, -100),
      month('2025-02', -400, -150),
      month('2025-03', 900, 900),
    ]);
    expect(summary.peakExposureBefore).toBeCloseTo(500); // -100 → -500 → +400
    expect(summary.peakExposureAfter).toBeCloseTo(250);
    expect(summary.peakExposureMonthBefore).toBe('2025-02');
    // O financiamento adiou R$ 250 de capital próprio no pior mês.
    expect(summary.capitalSavedByFinancing).toBeCloseTo(250);
  });

  it('projeto que nunca fica negativo não tem exposição nem payback', () => {
    const { summary } = computeProjection([month('2025-01', 100, 100), month('2025-02', 50, 50)]);
    expect(summary.peakExposureBefore).toBe(0);
    expect(summary.peakExposureMonthBefore).toBeNull();
    // Sem capital exigido não há o que pagar de volta.
    expect(summary.breakevenMonthBefore).toBeNull();
  });

  it('a virada é o mês em que o acumulado volta ao positivo', () => {
    const { summary } = computeProjection([
      month('2025-01', -100, -100),
      month('2025-02', -100, -100),
      month('2025-03', 50, 50),
      month('2025-04', 200, 200),
    ]);
    expect(summary.breakevenMonthBefore).toBe('2025-04'); // em 03 ainda estava em -150
  });

  it('o payback só vale se a curva não afunda de novo (incorporação em fases)', () => {
    const { summary } = computeProjection([
      month('2025-01', -100, -100),
      month('2025-02', 150, 150), // volta ao positivo no fim da primeira torre…
      month('2025-03', -300, -300), // …e mergulha na obra da segunda
      month('2025-04', 500, 500),
    ]);
    expect(summary.peakExposureMonthBefore).toBe('2025-03');
    expect(summary.breakevenMonthBefore).toBe('2025-04');
  });

  it('o financiamento custa resultado e poupa capital próprio', () => {
    // O SFH cobre 700 do desembolso da obra e é devolvido depois da receita, com 80 de juros.
    const { summary } = computeProjection([
      month('2025-01', -1000, -300),
      month('2025-02', 0, 0),
      month('2025-03', 1500, 1500),
      month('2025-04', 0, -780),
    ]);
    expect(summary.totalBefore).toBeCloseTo(500);
    expect(summary.totalAfter).toBeCloseTo(420);
    expect(summary.financingCost).toBeCloseTo(80);
    expect(summary.peakExposureBefore).toBeCloseTo(1000);
    expect(summary.peakExposureAfter).toBeCloseTo(300);
    expect(summary.capitalSavedByFinancing).toBeCloseTo(700);
  });

  it('sem financiamento nenhum, as duas óticas coincidem', () => {
    const { summary } = computeProjection([
      month('2025-01', -1000, -1000),
      month('2025-02', 1500, 1500),
    ]);
    expect(summary.financingCost).toBeCloseTo(0);
    expect(summary.capitalSavedByFinancing).toBeCloseTo(0);
    expect(summary.totalBefore).toBeCloseTo(summary.totalAfter);
  });

  it('meses pulados não comprimem a TIR', () => {
    const gap = computeProjection([month('2025-01', -1000, -1000), month('2026-01', 1200, 1200)]);
    const dense = computeProjection([
      month('2025-01', -1000, -1000),
      ...Array.from({ length: 11 }, (_, i) =>
        month(`2025-${String(i + 2).padStart(2, '0')}`, 0, 0),
      ),
      month('2026-01', 1200, 1200),
    ]);
    expect(gap.summary.irrBefore).toBeCloseTo(dense.summary.irrBefore as number, 6);
    // 20% em doze meses.
    expect(gap.summary.irrBefore).toBeCloseTo(0.2, 3);
  });

  it('fluxo com várias trocas de sinal ainda tem TIR (formato real do Uniq)', () => {
    // Obra (saída), vendas e repasse (entrada) e cauda longa de despesas: o VPL fica negativo
    // nas DUAS pontas da faixa e positivo no meio.
    const rows: ProjectionRow[] = [];
    const put = (count: number, value: number) => {
      for (let i = 0; i < count; i++) {
        const t = rows.length;
        const ref = `20${21 + Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
        rows.push(month(ref, value, value));
      }
    };
    put(24, -1_000_000);
    put(18, 2_000_000);
    put(36, -50_000);
    const irr = computeProjection(rows).summary.irrBefore;
    expect(irr).not.toBeNull();
    expect(irr as number).toBeGreaterThan(0);
    expect(irr as number).toBeLessThan(5);
  });

  it('sem troca de sinal não inventa TIR: é nula, e não zero', () => {
    const { summary } = computeProjection([month('2025-01', 100, 100), month('2025-02', 100, 100)]);
    expect(summary.irrBefore).toBeNull();
    expect(summary.irrAfter).toBeNull();
  });

  it('lista vazia não quebra', () => {
    const { points, summary } = computeProjection([]);
    expect(points).toHaveLength(0);
    expect(summary.months).toBe(0);
    expect(summary.start).toBeNull();
    expect(summary.irrBefore).toBeNull();
  });

  it('mês sem nenhum dos dois lados é descartado', () => {
    const { summary } = computeProjection([
      month('2025-01', -100, -100),
      month('2025-02', null, null),
      month('2025-03', 100, 100),
    ]);
    expect(summary.months).toBe(2);
  });

  it('um lado nulo conta como zero só naquele cenário', () => {
    const { points } = computeProjection([month('2025-01', -100, null)]);
    expect(points[0]).toMatchObject({ beforeFinancing: -100, afterFinancing: 0 });
  });
});

describe('consolidação do book', () => {
  const a: ProjectionRow[] = [month('2025-01', -100, -100), month('2025-03', 150, 150)];
  const b: ProjectionRow[] = [month('2025-02', -100, -100), month('2025-04', 150, 150)];

  it('soma o fluxo mês a mês: o capital do book é o pior ponto da curva somada', () => {
    const book = consolidateProjection([
      { projectId: 'a', stakePct: 100, rows: a },
      { projectId: 'b', stakePct: 100, rows: b },
    ]);
    // a: pior mês 100 · b: pior mês 100 · juntos: -100, -200, -50, +100 → pior 200, e não 100 + 100 = 200?
    // Aqui coincide; o caso que descola está no teste de aceitação (Palme Book).
    expect(book.summary.peakExposureBefore).toBeCloseTo(200);
    expect(book.points.map((p) => p.month)).toEqual(['2025-01', '2025-02', '2025-03', '2025-04']);
  });

  it('o capital do book não é a soma dos piores meses quando os picos não coincidem', () => {
    const early: ProjectionRow[] = [month('2025-01', -100, -100), month('2025-02', 100, 100)];
    const late: ProjectionRow[] = [month('2025-03', -100, -100), month('2025-04', 100, 100)];
    const book = consolidateProjection([
      { projectId: 'early', stakePct: 100, rows: early },
      { projectId: 'late', stakePct: 100, rows: late },
    ]);
    expect(book.summary.peakExposureBefore).toBeCloseTo(100); // não 200
  });

  it('a alocação multiplica o fluxo de cada mês pela fatia', () => {
    const half = consolidateProjection([{ projectId: 'a', stakePct: 50, rows: a }]);
    const full = computeProjection(a);
    expect(half.summary.peakExposureBefore).toBeCloseTo(full.summary.peakExposureBefore / 2);
    expect(half.summary.totalBefore).toBeCloseTo(full.summary.totalBefore / 2);
  });

  it('um book de um projeto só reporta exatamente o que o projeto reporta', () => {
    const book = consolidateProjection([{ projectId: 'a', stakePct: 100, rows: a }]);
    expect(book.summary).toEqual(computeProjection(a).summary);
  });
});

describe('capital ainda exigido', () => {
  const view = computeProjection([
    month('2025-01', -100, -100),
    month('2025-02', -200, -200),
    month('2025-03', -100, -100),
    month('2025-04', 700, 700),
  ]);

  it('conta do mês de referência em diante, sem recontar o que já foi aportado', () => {
    // Em 2025-03 o acumulado até fevereiro é -300; o pior ponto à frente é -400.
    expect(outstandingCapital(view.points, '2025-03-15')).toBeCloseTo(100);
  });

  it('projeto que já passou do fundo do poço devolve zero', () => {
    expect(outstandingCapital(view.points, '2025-04-10')).toBe(0);
  });

  it('sem pontos à frente devolve zero', () => {
    expect(outstandingCapital(view.points, '2026-01-01')).toBe(0);
  });
});

describe('ticket médio', () => {
  it('é o VGV por unidade', () => {
    expect(averageTicket(620_000_000, 1131)).toBeCloseTo(548_187.44, 1);
  });

  it('nulo quando falta uma ponta: não finge um ticket que ninguém apurou', () => {
    expect(averageTicket(null, 10)).toBeNull();
    expect(averageTicket(1000, 0)).toBeNull();
    expect(averageTicket(0, 10)).toBeNull();
  });
});
