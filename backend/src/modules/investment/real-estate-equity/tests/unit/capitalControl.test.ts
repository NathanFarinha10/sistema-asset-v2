import { describe, expect, it } from 'vitest';

import { runCapitalControl } from '../../utils/capitalControl';

describe('controle automático de aportes e retorno', () => {
  it('chama capital só o suficiente para o caixa não ficar negativo', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -100 },
      { month: '2024-02', net: -50 },
      { month: '2024-03', net: 300 },
    ]);
    expect(r.totalCalled).toBeCloseTo(150, 2);
    expect(r.firstCallMonth).toBe('2024-01');
  });

  it('não devolve caixa de que o projeto ainda vai precisar', () => {
    // Caixa após o aporte em fev = 200. Mar e abr consomem 80, então o máximo sustentável a
    // devolver é 120 (os 100 chamados + 20 de lucro), e não 200.
    const r = runCapitalControl([
      { month: '2024-01', net: -100 },
      { month: '2024-02', net: 200 },
      { month: '2024-03', net: -40 },
      { month: '2024-04', net: -40 },
    ]);
    expect(r.totalCalled).toBeCloseTo(100, 2);
    expect(r.totalReturned).toBeCloseTo(120, 2);
    // O lucro devolvido bate com o que o projeto gerou (−100+200−40−40).
    expect(r.totalReturned - r.totalCalled).toBeCloseTo(20, 2);
    expect(r.rows[r.rows.length - 1].afterInvestment).toBeCloseTo(0, 2);
  });

  it('o caixa fica sempre não negativo depois dos aportes', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -500 },
      { month: '2024-02', net: 100 },
      { month: '2024-03', net: -300 },
      { month: '2024-04', net: 900 },
    ]);
    for (const row of r.rows) {
      expect(row.afterInvestment).toBeGreaterThanOrEqual(-0.01);
    }
  });

  it('chamado menos devolvido é o capital líquido investido', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -200 },
      { month: '2024-06', net: 350 },
    ]);
    expect(r.netInvested).toBeCloseTo(r.totalCalled - r.totalReturned, 2);
  });

  it('a exposição de pico é registrada com o mês', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -100 },
      { month: '2024-02', net: -200 },
      { month: '2024-03', net: 400 },
    ]);
    expect(r.peakExposure).toBeCloseTo(300, 2);
    expect(r.peakExposureMonth).toBe('2024-02');
  });

  it('o payback marca quando o cash-on-cash acumulado vira positivo', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -100 },
      { month: '2024-02', net: 60 },
      { month: '2024-03', net: 80 },
    ]);
    expect(r.paybackMonth).not.toBeNull();
    expect((r.paybackMonth as string) >= '2024-02').toBe(true);
  });

  it('projeto que só consome caixa não devolve nada', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -100 },
      { month: '2024-02', net: -100 },
    ]);
    expect(r.totalReturned).toBeCloseTo(0);
    expect(r.totalCalled).toBeCloseTo(200, 2);
    expect(r.paybackMonth).toBeNull();
    expect(r.firstReturnMonth).toBeNull();
    // Sem troca de sinal no fluxo, não há TIR: nula, e não zero.
    expect(r.irr).toBeNull();
  });

  it('fluxo vazio não é aplicável', () => {
    const r = runCapitalControl([]);
    expect(r.applicable).toBe(false);
    expect(r.totalCalled).toBe(0);
    expect(r.irr).toBeNull();
  });

  it('a TIR respeita o calendário mesmo com meses ausentes no fluxo', () => {
    // Regressão: o fluxo era passado à TIR como "uma posição = um mês", e jan/24 → jan/25 virava
    // dois meses seguidos: 30% no período eram 30% AO MÊS (TIR de 2.229% a.a.).
    const r = runCapitalControl([
      { month: '2024-01', net: -1000 },
      { month: '2025-01', net: 1300 },
    ]);
    expect(r.irr as number).toBeCloseTo(0.3, 2);
  });

  it('fluxo denso e fluxo esparso equivalentes dão a mesma TIR', () => {
    const sparse = runCapitalControl([
      { month: '2024-01', net: -1000 },
      { month: '2024-07', net: 1150 },
    ]);
    const dense = runCapitalControl([
      { month: '2024-01', net: -1000 },
      { month: '2024-02', net: 0 },
      { month: '2024-03', net: 0 },
      { month: '2024-04', net: 0 },
      { month: '2024-05', net: 0 },
      { month: '2024-06', net: 0 },
      { month: '2024-07', net: 1150 },
    ]);
    expect(sparse.irr as number).toBeCloseTo(dense.irr as number, 4);
  });

  it('o cash-on-cash acumulado da última linha fecha com chamado e devolvido', () => {
    const r = runCapitalControl([
      { month: '2024-01', net: -300 },
      { month: '2024-05', net: 500 },
      { month: '2024-09', net: -100 },
      { month: '2024-12', net: 200 },
    ]);
    const last = r.rows[r.rows.length - 1];
    expect(last.cashOnCashCumulative).toBeCloseTo(r.totalReturned - r.totalCalled, 1);
  });

  it('aceita o mês com dia, como o fluxo datado do sistema anterior', () => {
    const r = runCapitalControl([
      { month: '2024-01-01', net: -1000 },
      { month: '2025-01-01', net: 1300 },
    ]);
    expect(r.firstCallMonth).toBe('2024-01-01');
    expect(r.irr as number).toBeCloseTo(0.3, 2);
  });
});
