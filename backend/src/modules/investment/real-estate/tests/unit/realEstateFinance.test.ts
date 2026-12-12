import { describe, expect, it } from 'vitest';

import {
  checkDebt,
  checkDebtSituation,
  checkInstallment,
  checkPremises,
  checkRecurring,
  deriveDebts,
  deriveFinance,
  derivePremises,
  deriveRecurring,
  monthlyAmount,
} from '../../utils/realEstateFinance';
import type { StoredEvent } from '../../utils/realEstateFlow';

let counter = 0;
const event = (over: Partial<StoredEvent> & Pick<StoredEvent, 'kind'>): StoredEvent => {
  counter += 1;
  return {
    id: `f${counter}`,
    instrumentId: 'bv-204',
    proposalId: null,
    occurredOn: '2026-10-01',
    data: {},
    reversesId: null,
    recordedAt: `2026-10-01T10:00:${String(counter).padStart(2, '0')}.000Z`,
    recordedBy: 'u1',
    requestedBy: null,
    approvedBy: null,
    ...over,
  };
};
const premises = (data: Record<string, unknown>) => event({ kind: 'premissas', data });
const TODAY = '2026-11-23';

describe('premissas financeiras', () => {
  it('o último fato vale por campo; campo ausente não apaga o que já estava preenchido', () => {
    const p = derivePremises([
      premises({ valor_aquisicao: 500_000, comissao_pct: 6 }),
      premises({ valor_mercado: 520_000 }),
    ]);
    expect(p).toMatchObject({
      acquisitionValue: 500_000,
      commissionPct: 6,
      marketValue: 520_000,
    });
  });

  it('estornar o fato devolve o campo ao que estava antes', () => {
    const first = premises({ valor_aquisicao: 500_000 });
    const second = premises({ valor_aquisicao: 480_000 });
    expect(derivePremises([first, second]).acquisitionValue).toBe(480_000);
    const reversal = event({ kind: 'estorno', reversesId: second.id });
    expect(derivePremises([first, second, reversal]).acquisitionValue).toBe(500_000);
  });

  it('valor de aquisição zero é valor informado, não ausência', () => {
    expect(derivePremises([premises({ valor_aquisicao: 0 })]).acquisitionValue).toBe(0);
  });

  it('confere: ao menos um campo, sem valor negativo, comissão de 0 a 100 e datas não futuras', () => {
    expect(checkPremises({}, TODAY)).toMatchObject({ code: 'PREMISSA_VAZIA' });
    expect(checkPremises({ valor_mercado: -1 }, TODAY)).toMatchObject({ code: 'VALOR_INVALIDO' });
    expect(checkPremises({ comissao_pct: 120 }, TODAY)).toMatchObject({
      code: 'COMISSAO_INVALIDA',
    });
    expect(checkPremises({ data_aquisicao: '2027-01-01' }, TODAY)).toMatchObject({
      code: 'DATA_INVALIDA',
    });
    expect(checkPremises({ valor_mercado: 1, comissao_pct: 6 }, TODAY).ok).toBe(true);
  });
});

describe('despesas recorrentes e carrego', () => {
  it('põe cada periodicidade na régua mensal (anual ÷ 12, trimestral ÷ 3)', () => {
    expect(monthlyAmount(1_200, 'anual')).toBe(100);
    expect(monthlyAmount(900, 'trimestral')).toBe(300);
    expect(monthlyAmount(300, 'mensal')).toBe(300);
    expect(monthlyAmount(600, 'semestral')).toBe(100);
    expect(monthlyAmount(600, 'bimestral')).toBe(300);
  });

  it('o carrego soma só o que o fundo paga: água e energia do inquilino ficam de fora', () => {
    const events = [
      event({
        kind: 'despesa_recorrente',
        data: {
          descricao: 'Condomínio',
          valor: 800,
          periodicidade: 'mensal',
          pago_pelo_fundo: true,
        },
      }),
      event({
        kind: 'despesa_recorrente',
        data: { descricao: 'IPTU', valor: 2_400, periodicidade: 'anual', pago_pelo_fundo: true },
      }),
      event({
        kind: 'despesa_recorrente',
        data: { descricao: 'Água', valor: 100, periodicidade: 'mensal', pago_pelo_fundo: false },
      }),
    ];
    expect(deriveRecurring(events)).toHaveLength(3);
    expect(deriveFinance(events, null, TODAY).metrics.monthlyCarry).toBe(1_000);
  });

  it('despesa estornada sai do carrego', () => {
    const rent = event({
      kind: 'despesa_recorrente',
      data: { descricao: 'Seguro', valor: 120, periodicidade: 'mensal' },
    });
    const events = [rent, event({ kind: 'estorno', reversesId: rent.id })];
    expect(deriveFinance(events, null, TODAY).metrics.monthlyCarry).toBe(0);
  });

  it('confere descrição, valor positivo e periodicidade conhecida', () => {
    expect(checkRecurring({ description: ' ', amount: 1, periodicity: 'mensal' })).toMatchObject({
      code: 'DESCRICAO_OBRIGATORIA',
    });
    expect(checkRecurring({ description: 'x', amount: 0, periodicity: 'mensal' })).toMatchObject({
      code: 'VALOR_INVALIDO',
    });
    expect(checkRecurring({ description: 'x', amount: 1, periodicity: 'diaria' })).toMatchObject({
      code: 'PERIODICIDADE_INVALIDA',
    });
    expect(checkRecurring({ description: 'x', amount: 1, periodicity: 'anual' }).ok).toBe(true);
  });
});

describe('débitos', () => {
  const debt = (over: Record<string, unknown> = {}) =>
    event({
      kind: 'debito',
      data: { descricao: 'IPTU 2025', valor: 3_000, situacao: 'em_aberto', ...over },
    });

  it('a situação muda por fato novo; quitado sai dos débitos em aberto', () => {
    const d = debt();
    const events = [
      d,
      debt({ descricao: 'Condomínio', valor: 1_000, situacao: 'judicial' }),
      event({ kind: 'debito_situacao', data: { debito_id: d.id, situacao: 'quitado' } }),
    ];
    const debts = deriveDebts(events);
    expect(debts.find((x) => x.eventId === d.id)?.situation).toBe('quitado');
    expect(deriveFinance(events, null, TODAY).metrics.openDebts).toBe(1_000);
  });

  it('confere o débito e a troca de situação', () => {
    const d = debt();
    const debts = deriveDebts([d]);
    expect(checkDebt({ description: 'x', amount: 1, situation: 'em_aberto' }).ok).toBe(true);
    expect(checkDebt({ description: 'x', amount: 1, situation: 'pago' })).toMatchObject({
      code: 'SITUACAO_INVALIDA',
    });
    expect(checkDebtSituation(debts, 'nope', 'quitado')).toMatchObject({
      code: 'DEBITO_NAO_ENCONTRADO',
    });
    expect(checkDebtSituation(debts, d.id, 'em_aberto')).toMatchObject({ code: 'SEM_MUDANCA' });
    expect(checkDebtSituation(debts, d.id, 'quitado').ok).toBe(true);
  });
});

describe('fluxo a receber', () => {
  it('soma as parcelas e as ordena por vencimento', () => {
    const events = [
      event({ kind: 'parcela', occurredOn: '2027-02-01', data: { valor: 100 } }),
      event({ kind: 'parcela', occurredOn: '2027-01-01', data: { valor: 250.5 } }),
    ];
    const finance = deriveFinance(events, null, TODAY);
    expect(finance.installments.map((i) => i.dueDate)).toEqual(['2027-01-01', '2027-02-01']);
    expect(finance.metrics.installmentsTotal).toBe(350.5);
    expect(checkInstallment({ amount: 0, dueDate: '2027-01-01' })).toMatchObject({
      code: 'VALOR_INVALIDO',
    });
  });
});

describe('métricas do imóvel (caso BV-204 do pacote, aceitação 4)', () => {
  const bv204 = [
    premises({
      data_aquisicao: '2023-12-01',
      valor_aquisicao: 500_000,
      valor_mercado: 500_000,
      valor_contabil: 500_000,
      preco_pedido: 500_000,
      comissao_pct: 6,
      data_estoque: '2026-07-20',
    }),
  ];

  it('líquido = pedido − comissão; lucro projetado −30.000; ROI −6%', () => {
    const m = deriveFinance(bv204, null, TODAY).metrics;
    expect(m.netToFund).toBe(470_000);
    expect(m.projectedProfit).toBe(-30_000);
    expect(m.surplus).toBe(-30_000);
    expect(m.roi).toBeCloseTo(-0.06, 10);
  });

  it('dias em estoque contam até a venda, se houver, e senão até hoje', () => {
    expect(deriveFinance(bv204, null, TODAY).metrics.daysInStock).toBe(126);
    expect(deriveFinance(bv204, '2026-08-19', TODAY).metrics.daysInStock).toBe(30);
  });

  it('os custos lançados entram no custo total e no ROI', () => {
    const events = [
      ...bv204,
      event({
        kind: 'lancamento',
        occurredOn: '2026-09-01',
        data: { tipo: 'custo', descricao: 'Reforma', valor: 10_000 },
      }),
      event({
        kind: 'lancamento',
        occurredOn: '2026-09-02',
        data: { tipo: 'despesa', descricao: 'Condomínio', valor: 800 },
      }),
    ];
    const m = deriveFinance(events, null, TODAY).metrics;
    expect(m.totalCost).toBe(510_000);
    expect(m.projectedProfit).toBe(-40_000);
  });

  it('sem preço ou sem custo é "sem dado", nunca −100% nem lucro zero', () => {
    const m = deriveFinance([premises({ valor_aquisicao: 500_000 })], null, TODAY).metrics;
    expect(m.roi).toBeNull();
    expect(m.projectedProfit).toBeNull();
    expect(m.surplus).toBeNull();
    const semCusto = deriveFinance(
      [premises({ preco_pedido: 470_000, comissao_pct: 0 })],
      null,
      TODAY,
    ).metrics;
    expect(semCusto.roi).toBeNull();
    expect(semCusto.totalCost).toBeNull();
  });

  it('sem comissão informada o líquido não se inventa; o líquido informado vale', () => {
    expect(
      deriveFinance([premises({ preco_pedido: 500_000 })], null, TODAY).metrics.netToFund,
    ).toBeNull();
    expect(
      deriveFinance(
        [premises({ preco_pedido: 500_000, valor_liquido_fundo: 480_000 })],
        null,
        TODAY,
      ).metrics.netToFund,
    ).toBe(480_000);
  });

  it('sem líquido, o ROI usa o valor de mercado como saída', () => {
    const m = deriveFinance(
      [premises({ valor_aquisicao: 400_000, valor_mercado: 500_000 })],
      null,
      TODAY,
    ).metrics;
    expect(m.roi).toBeCloseTo(0.25, 10);
  });
});
