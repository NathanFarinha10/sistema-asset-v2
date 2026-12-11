import { describe, expect, it } from 'vitest';

import {
  detectLayout,
  INSTALLMENT_FIELDS,
  MONTHLY_FIELDS,
  parseMonth,
  paymentsTemplateCsv,
  planCashFacts,
  readPayments,
  suggestColumns,
  type KnownCashFact,
  type MonthlyCashFact,
  type PaymentMapping,
} from '../../utils/creditPayments';
import { cashCoverage, receiptSeries, vintageSeries } from '../../utils/creditCashSeries';
import { parseCsv, tabulate } from '../../utils/servicerSheet';

const TODAY = '2026-12-10';

const installments = (
  csv: string,
  options: { asOf?: string; vehicleOfCode?: (c: string) => string | null } = {},
) => {
  const { headers, rows } = tabulate(parseCsv(csv));
  const mapping = suggestColumns(INSTALLMENT_FIELDS, headers) as PaymentMapping<string>;
  return readPayments(rows, { layout: 'parcelas', mapping, today: TODAY, ...options });
};
const monthly = (csv: string) => {
  const { headers, rows } = tabulate(parseCsv(csv));
  const mapping = suggestColumns(MONTHLY_FIELDS, headers) as PaymentMapping<string>;
  return readPayments(rows, { layout: 'mensal', mapping, today: TODAY });
};

describe('Pagamentos › leiaute e mapeamento', () => {
  it('reconhece o leiaute pelas colunas, não pela posição', () => {
    expect(detectLayout(['Contrato', 'Vencimento', 'Valor devido'])).toBe('parcelas');
    expect(detectLayout(['Mês', 'Fundo', 'Recebimentos'])).toBe('mensal');
    expect(detectLayout(['a', 'b'])).toBeNull();
    // cabeçalho ambíguo: não se adivinha
    expect(detectLayout(['codigo', 'vencimento', 'veiculo', 'mes', 'recebimentos'])).toBeNull();
  });

  it('"valor pago" não é tomado por "valor devido"', () => {
    const mapping = suggestColumns(INSTALLMENT_FIELDS, [
      'Código servicer',
      'Vencimento',
      'Valor devido',
      'Valor pago',
      'Data pagamento',
    ]);
    expect(mapping).toMatchObject({
      code: 'Código servicer',
      dueDate: 'Vencimento',
      dueAmount: 'Valor devido',
      paidAmount: 'Valor pago',
      paidOn: 'Data pagamento',
    });
  });

  it('lê o mês em AAAA-MM, MM/AAAA, jun/26 e data completa', () => {
    expect(parseMonth('2026-06')).toBe('2026-06');
    expect(parseMonth('06/2026')).toBe('2026-06');
    expect(parseMonth('jun/26')).toBe('2026-06');
    expect(parseMonth('2026-06-30')).toBe('2026-06');
    expect(parseMonth('13/2026')).toBeNull();
    expect(parseMonth('')).toBeNull();
  });

  it('os modelos se leem de volta', () => {
    const parcelas = installments(paymentsTemplateCsv('parcelas'));
    expect(parcelas.refusal).toBeNull();
    expect(parcelas.counts.used).toBe(2);
    const mensal = monthly(paymentsTemplateCsv('mensal'));
    expect(mensal.refusal).toBeNull();
    expect(mensal.facts).toEqual([
      {
        vehicle: 'FIDC HIGH BRAVE',
        month: '2026-06',
        received: 213358,
        vintagePaid: 83515,
        vintageOverdue: 41900,
      },
    ]);
  });
});

describe('Pagamentos › por parcela', () => {
  const csv = [
    'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
    'A;FIDC X;2026-05-10;1000,00;1000,00;2026-05-12',
    'B;FIDC X;2026-05-20;500,00;200,00;2026-06-02',
    'C;FIDC X;2026-06-10;800,00;0;',
    'D;FIDC X;2026-07-10;900,00;;',
  ].join('\n');

  it('o recebido vai para o mês do pagamento e a safra para o mês do vencimento', () => {
    const read = installments(csv, { asOf: '2026-06-30' });
    expect(read.refusal).toBeNull();
    expect(read.facts).toEqual([
      {
        vehicle: 'FIDC X',
        month: '2026-05',
        received: 1000,
        vintagePaid: 1200,
        vintageOverdue: 300,
      },
      { vehicle: 'FIDC X', month: '2026-06', received: 200, vintagePaid: 0, vintageOverdue: 800 },
    ]);
  });

  it('parcela que vence depois da data-base ainda não é atraso', () => {
    const read = installments(csv, { asOf: '2026-06-30' });
    expect(read.facts.find((f) => f.month === '2026-07')).toBeUndefined();
  });

  it('mês com safra e sem pagamento é recebido zero, não desconhecido', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;V;2026-05-10;100;0;',
      ].join('\n'),
      { asOf: '2026-06-30' },
    );
    expect(read.facts[0]).toMatchObject({ month: '2026-05', received: 0, vintageOverdue: 100 });
  });

  it('pago acima do devido conta o devido na safra, e o excesso vira achado', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;V;2026-05-10;100;150;2026-05-11',
      ].join('\n'),
      { asOf: '2026-06-30' },
    );
    expect(read.facts[0]).toMatchObject({ received: 150, vintagePaid: 100, vintageOverdue: 0 });
    expect(read.findings.map((f) => f.code)).toContain('pago_acima_do_devido');
  });

  it('pago sem data e pagamento depois da data-base ficam fora do caixa, com achado', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;V;2026-05-10;100;100;',
        'B;V;2026-05-11;100;100;2026-07-15',
      ].join('\n'),
      { asOf: '2026-06-30' },
    );
    expect(read.facts[0].received).toBe(0);
    expect(read.facts[0].vintagePaid).toBe(200);
    expect(read.findings.map((f) => f.code).sort()).toEqual([
      'pagamento_depois_da_data_base',
      'pago_sem_data',
    ]);
  });

  it('o veículo vem do cadastro quando o arquivo não o traz', () => {
    const read = installments(
      [
        'codigo_servicer;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;2026-05-10;100;100;2026-05-11',
      ].join('\n'),
      { asOf: '2026-06-30', vehicleOfCode: (code) => (code === 'A' ? 'FIDC Z' : null) },
    );
    expect(read.facts[0].vehicle).toBe('FIDC Z');
  });

  it('linha sem veículo, sem código ou ilegível é recusada com a linha, e o resto entra', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;V;2026-05-10;100;100;2026-05-11',
        'B;;2026-05-10;100;100;2026-05-11',
        ';V;2026-05-10;100;100;2026-05-11',
        'C;V;não sei;100;100;2026-05-11',
        'D;V;2026-05-10;abc;100;2026-05-11',
        'E;V;2026-05-10;-5;0;',
      ].join('\n'),
      { asOf: '2026-06-30' },
    );
    expect(read.counts).toMatchObject({ used: 1, refusedRows: 5 });
    expect(read.findings.map((f) => `${f.line}:${f.code}`)).toEqual([
      '2:sem_veiculo',
      '3:sem_codigo',
      '4:vencimento_ilegivel',
      '5:valor_devido_ilegivel',
      '6:valor_negativo',
    ]);
  });

  it('recusa o arquivo sem data-base, com data-base no futuro, vazio ou sem coluna obrigatória', () => {
    const body = 'A;V;2026-05-10;100;100;2026-05-11';
    const head = 'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento';
    expect(installments(`${head}\n${body}`).refusal?.code).toBe('SEM_DATA_BASE');
    expect(installments(`${head}\n${body}`, { asOf: '2027-01-01' }).refusal?.code).toBe(
      'DATA_BASE_NO_FUTURO',
    );
    expect(installments(`${head}\n`, { asOf: '2026-06-30' }).refusal?.code).toBe('ARQUIVO_VAZIO');
    const noDue = installments('codigo_servicer;veiculo;valor_pago\nA;V;100', {
      asOf: '2026-06-30',
    });
    expect(noDue.refusal).toMatchObject({ code: 'COLUNA_FALTANDO' });
    expect(noDue.refusal?.message).toContain('Vencimento da parcela');
  });

  it('a data-base pode vir numa coluna do arquivo', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento;data_base',
        'A;V;2026-05-10;100;100;2026-05-11;2026-06-30',
      ].join('\n'),
    );
    expect(read.asOf).toBe('2026-06-30');
    expect(read.refusal).toBeNull();
  });

  it('soma centavos sem a deriva do ponto flutuante', () => {
    const read = installments(
      [
        'codigo_servicer;veiculo;vencimento;valor_devido;valor_pago;data_pagamento',
        'A;V;2026-05-10;0,10;0,10;2026-05-11',
        'B;V;2026-05-10;0,20;0,20;2026-05-11',
      ].join('\n'),
      { asOf: '2026-06-30' },
    );
    expect(read.facts[0].received).toBe(0.3);
  });
});

describe('Pagamentos › mensal por veículo (histórico do painel)', () => {
  it('traz os três números, com vazio como nulo e nunca zero', () => {
    const read = monthly(
      [
        'veiculo;mes;recebimentos;safra_recebido;safra_inadimplente',
        'FIM B2C WAREHOUSE;06/2026;10072;9579;49015',
        'FIM B2C WAREHOUSE;2026-05;17548;;',
      ].join('\n'),
    );
    expect(read.facts).toEqual([
      {
        vehicle: 'FIM B2C WAREHOUSE',
        month: '2026-05',
        received: 17548,
        vintagePaid: null,
        vintageOverdue: null,
      },
      {
        vehicle: 'FIM B2C WAREHOUSE',
        month: '2026-06',
        received: 10072,
        vintagePaid: 9579,
        vintageOverdue: 49015,
      },
    ]);
  });

  it('recusa mês do futuro, mês ilegível e valor negativo; repetido vale a primeira linha', () => {
    const read = monthly(
      [
        'veiculo;mes;recebimentos',
        'V;2027-01;10',
        'V;xx;10',
        'V;2026-05;-1',
        'V;2026-04;100',
        'V;2026-04;999',
      ].join('\n'),
    );
    expect(read.facts).toEqual([
      { vehicle: 'V', month: '2026-04', received: 100, vintagePaid: null, vintageOverdue: null },
    ]);
    expect(read.findings.map((f) => f.code)).toEqual([
      'mes_no_futuro',
      'mes_ilegivel',
      'valor_negativo',
      'mes_repetido',
    ]);
  });
});

describe('Séries de pagamento', () => {
  const fact = (
    vehicle: string,
    month: string,
    received: number | null,
    paid: number | null = null,
    overdue: number | null = null,
  ) => ({
    vehicle,
    month,
    received,
    vintagePaid: paid,
    vintageOverdue: overdue,
  });

  it('recebimento: meses contíguos até o último, com a lacuna marcada e não tratada como zero conhecido', () => {
    const series = receiptSeries([fact('A', '2026-03', 100), fact('A', '2026-06', 400)], 'A', 4);
    expect(series.points).toEqual([
      { month: '2026-03', value: 100, known: true },
      { month: '2026-04', value: 0, known: false },
      { month: '2026-05', value: 0, known: false },
      { month: '2026-06', value: 400, known: true },
    ]);
    expect(series.total).toBe(500);
  });

  it('soma os veículos do escopo e dá a média só dos meses apurados, sem contar a lacuna como zero', () => {
    const facts = [fact('A', '2026-06', 100), fact('B', '2026-06', 50), fact('A', '2026-04', 30)];
    const all = receiptSeries(facts, null, 3);
    expect(all.points.at(-1)).toEqual({ month: '2026-06', value: 150, known: true });
    expect(all.averageOver).toBe(2);
    expect(all.average).toBe(90);
    expect(receiptSeries(facts, 'B', 3).points.at(-1)?.value).toBe(50);
  });

  it('vira o ano sem pular mês e sem fato devolve série vazia', () => {
    const series = receiptSeries([fact('A', '2025-12', 1), fact('A', '2026-02', 1)], 'A', 3);
    expect(series.points.map((p) => p.month)).toEqual(['2025-12', '2026-01', '2026-02']);
    // antes do primeiro dado não há ponto
    expect(receiptSeries([fact('A', '2026-02', 1)], 'A', 6).points.map((p) => p.month)).toEqual([
      '2026-02',
    ]);
    expect(receiptSeries([], null)).toEqual({
      vehicle: null,
      points: [],
      average: null,
      averageOver: 0,
      total: 0,
    });
  });

  it('rastro: % pago e em aberto da safra, só dos meses apurados', () => {
    const series = vintageSeries(
      [fact('A', '2026-05', 10, 75, 25), fact('A', '2026-06', 10), fact('B', '2026-05', 0, 25, 75)],
      null,
    );
    expect(series.points).toEqual([
      { month: '2026-05', paid: 100, overdue: 100, pctPaid: 50, pctOverdue: 50 },
    ]);
  });

  it('cobertura: lista os meses que faltam entre o primeiro e o último', () => {
    expect(
      cashCoverage([
        fact('A', '2026-01', 1),
        fact('A', '2026-04', 1),
        fact('A', '2026-05', null, 1, 1),
      ]),
    ).toEqual([
      {
        vehicle: 'A',
        first: '2026-01',
        last: '2026-04',
        missingMonths: ['2026-02', '2026-03'],
        monthsWithData: 2,
      },
    ]);
  });
});

describe('Pagamentos › o que o arquivo muda', () => {
  const ids = new Map([['fidc x', 'v1']]);
  const incoming = (over: Partial<MonthlyCashFact> = {}): MonthlyCashFact => ({
    vehicle: 'FIDC X',
    month: '2026-05',
    received: 100,
    vintagePaid: 80,
    vintageOverdue: 20,
    ...over,
  });
  const known = (over: Partial<KnownCashFact> = {}): KnownCashFact => ({
    ...incoming(),
    vehicleId: 'v1',
    ...over,
  });

  it('mês novo entra; o mesmo arquivo duas vezes não muda nada', () => {
    const first = planCashFacts([incoming()], [], ids);
    expect(first.changed).toHaveLength(1);
    expect(first.unchanged).toBe(0);
    const again = planCashFacts([incoming()], [known()], ids);
    expect(again.changed).toHaveLength(0);
    expect(again.unchanged).toBe(1);
  });

  it('número corrigido abre fato novo; o centavo flutuante não conta como mudança', () => {
    expect(planCashFacts([incoming({ received: 150 })], [known()], ids).changed).toHaveLength(1);
    expect(
      planCashFacts([incoming({ received: 100.000000001 })], [known()], ids).changed,
    ).toHaveLength(0);
  });

  it('branco nunca apaga o preenchido: o campo herda o valor conhecido e fica listado', () => {
    const plan = planCashFacts(
      [incoming({ received: 120, vintagePaid: null, vintageOverdue: null })],
      [known()],
      ids,
    );
    expect(plan.changed[0]).toMatchObject({
      received: 120,
      vintagePaid: 80,
      vintageOverdue: 20,
      carriedFields: ['vintagePaid', 'vintageOverdue'],
    });
    // só em branco, sem nada novo: não muda
    expect(
      planCashFacts(
        [incoming({ received: null, vintagePaid: null, vintageOverdue: null })],
        [known()],
        ids,
      ).changed,
    ).toHaveLength(0);
  });

  it('o zero é valor, não ausência: zero no arquivo apaga o valor de antes', () => {
    const plan = planCashFacts([incoming({ vintageOverdue: 0 })], [known()], ids);
    expect(plan.changed[0].vintageOverdue).toBe(0);
    expect(plan.changed[0].carriedFields).toEqual([]);
  });

  it('veículo desconhecido fica de fora, uma vez só nos achados, e não cria veículo', () => {
    const plan = planCashFacts(
      [
        incoming({ vehicle: 'FIDC FANTASMA' }),
        incoming({ vehicle: 'FIDC FANTASMA', month: '2026-06' }),
      ],
      [],
      ids,
    );
    expect(plan.changed).toEqual([]);
    expect(plan.unknownVehicles).toEqual(['FIDC FANTASMA']);
    expect(plan.findings.filter((f) => f.code === 'veiculo_desconhecido')).toHaveLength(1);
  });

  it('casa o nome do veículo sem diferenciar maiúsculas', () => {
    expect(planCashFacts([incoming({ vehicle: 'fidc x' })], [], ids).changed[0].vehicleId).toBe(
      'v1',
    );
  });
});
