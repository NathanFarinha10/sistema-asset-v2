import { describe, expect, it } from 'vitest';

import {
  addMonths,
  checkDebt,
  checkDebtSituation,
  checkInstallment,
  checkLawsuit,
  checkLawsuitStatus,
  checkPremises,
  checkRecurring,
  deriveDebts,
  deriveFinance,
  deriveInstallments,
  deriveLawsuits,
  derivePremises,
  deriveRecurring,
  monthlyAmount,
  planDueDates,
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
  it('um plano de parcelas de mesmo valor é um só fato: datas pelo intervalo, total = valor × quantidade', () => {
    const plan = event({
      kind: 'parcela',
      occurredOn: '2027-01-31',
      data: { valor: 1_000.5, quantidade: 4, periodicidade: 'mensal', descricao: 'Financiamento' },
    });
    const [p] = deriveFinance([plan], null, TODAY).installments;
    expect(p).toMatchObject({
      eventId: plan.id,
      count: 4,
      amount: 1_000.5,
      total: 4_002,
      firstDue: '2027-01-31',
      lastDue: '2027-04-30',
    });
    expect(planDueDates(p)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('a periodicidade põe o intervalo; sem quantidade é uma parcela só', () => {
    expect(addMonths('2027-01-15', 12)).toBe('2028-01-15');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    const quarterly = event({
      kind: 'parcela',
      occurredOn: '2027-01-10',
      data: { valor: 100, quantidade: 3, periodicidade: 'trimestral' },
    });
    expect(planDueDates(deriveInstallments([quarterly])[0])).toEqual([
      '2027-01-10',
      '2027-04-10',
      '2027-07-10',
    ]);
    const single = deriveInstallments([
      event({ kind: 'parcela', occurredOn: '2027-02-01', data: { valor: 100 } }),
    ])[0];
    expect(single).toMatchObject({ count: 1, total: 100, lastDue: '2027-02-01' });
  });

  it('soma os planos e os ordena pelo primeiro vencimento; estornar desfaz o plano inteiro', () => {
    const late = event({
      kind: 'parcela',
      occurredOn: '2027-06-01',
      data: { valor: 100, quantidade: 2 },
    });
    const early = event({
      kind: 'parcela',
      occurredOn: '2027-01-01',
      data: { valor: 250.5, quantidade: 3 },
    });
    const finance = deriveFinance([late, early], null, TODAY);
    expect(finance.installments.map((i) => i.firstDue)).toEqual(['2027-01-01', '2027-06-01']);
    expect(finance.metrics.installmentsTotal).toBe(951.5);
    const reversed = deriveFinance(
      [late, early, event({ kind: 'estorno', reversesId: early.id })],
      null,
      TODAY,
    );
    expect(reversed.metrics.installmentsTotal).toBe(200);
  });

  it('confere valor, vencimento, quantidade de 1 a 600 e periodicidade', () => {
    const ok = { amount: 100, dueDate: '2027-01-01', count: 12, periodicity: 'mensal' };
    expect(checkInstallment(ok).ok).toBe(true);
    expect(checkInstallment({ ...ok, amount: 0 })).toMatchObject({ code: 'VALOR_INVALIDO' });
    expect(checkInstallment({ ...ok, dueDate: '' })).toMatchObject({ code: 'DATA_INVALIDA' });
    expect(checkInstallment({ ...ok, count: 0 })).toMatchObject({ code: 'QUANTIDADE_INVALIDA' });
    expect(checkInstallment({ ...ok, count: 601 })).toMatchObject({ code: 'QUANTIDADE_INVALIDA' });
    expect(checkInstallment({ ...ok, count: 2.5 })).toMatchObject({ code: 'QUANTIDADE_INVALIDA' });
    expect(checkInstallment({ ...ok, periodicity: 'diaria' })).toMatchObject({
      code: 'PERIODICIDADE_INVALIDA',
    });
  });
});

describe('demandas judiciais', () => {
  const lawsuit = (over: Record<string, unknown> = {}) =>
    event({
      kind: 'demanda_judicial',
      occurredOn: '2026-03-10',
      data: {
        tipo: 'execucao',
        descricao: 'Execução de título extrajudicial',
        papel: 'autor',
        situacao: 'em_andamento',
        numero: '0001234-56.2026.8.09.0000',
        valor_da_causa: 250_000,
        ...over,
      },
    });

  it('deriva a demanda com tipo, lado, número e situação', () => {
    const [l] = deriveLawsuits([lawsuit()]);
    expect(l).toMatchObject({
      kind: 'execucao',
      role: 'autor',
      status: 'em_andamento',
      number: '0001234-56.2026.8.09.0000',
      claimValue: 250_000,
      filedOn: '2026-03-10',
    });
  });

  it('a situação muda por fato novo e o histórico fica; estornar a demanda a tira', () => {
    const l = lawsuit();
    const change = event({
      kind: 'demanda_situacao',
      occurredOn: '2026-09-01',
      data: { demanda_id: l.id, situacao: 'sentenciada' },
    });
    const [now] = deriveLawsuits([l, change]);
    expect(now).toMatchObject({ status: 'sentenciada', since: '2026-09-01' });
    expect(deriveLawsuits([l, change, event({ kind: 'estorno', reversesId: l.id })])).toEqual([]);
  });

  it('ignora demanda com tipo, lado ou situação que não existem', () => {
    expect(deriveLawsuits([lawsuit({ tipo: 'xyz' })])).toEqual([]);
    expect(deriveLawsuits([lawsuit({ papel: 'juiz' })])).toEqual([]);
  });

  it('confere a demanda e a troca de situação', () => {
    const ok = {
      kind: 'execucao',
      role: 'autor',
      status: 'em_andamento',
      description: 'x',
      claimValue: null,
      filedOn: null,
    };
    expect(checkLawsuit(ok, TODAY).ok).toBe(true);
    expect(checkLawsuit({ ...ok, kind: 'x' }, TODAY)).toMatchObject({ code: 'TIPO_INVALIDO' });
    expect(checkLawsuit({ ...ok, role: 'x' }, TODAY)).toMatchObject({ code: 'PAPEL_INVALIDO' });
    expect(checkLawsuit({ ...ok, description: ' ' }, TODAY)).toMatchObject({
      code: 'DESCRICAO_OBRIGATORIA',
    });
    expect(checkLawsuit({ ...ok, claimValue: -1 }, TODAY)).toMatchObject({
      code: 'VALOR_INVALIDO',
    });
    expect(checkLawsuit({ ...ok, filedOn: '2027-01-01' }, TODAY)).toMatchObject({
      code: 'DATA_INVALIDA',
    });
    const l = lawsuit();
    const lawsuits = deriveLawsuits([l]);
    expect(checkLawsuitStatus(lawsuits, 'nope', 'encerrada')).toMatchObject({
      code: 'DEMANDA_NAO_ENCONTRADA',
    });
    expect(checkLawsuitStatus(lawsuits, l.id, 'em_andamento')).toMatchObject({
      code: 'SEM_MUDANCA',
    });
    expect(checkLawsuitStatus(lawsuits, l.id, 'encerrada').ok).toBe(true);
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
