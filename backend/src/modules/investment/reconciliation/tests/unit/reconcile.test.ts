import { describe, expect, it } from 'vitest';

import { RECONCILIATION_POLICY } from '../../utils/policy';
import { reconcile, sameDifference, type AdminSide, type BookSide } from '../../utils/reconcile';

const policy = RECONCILIATION_POLICY;

const book = (extra: Partial<BookSide> = {}): BookSide => ({
  lines: [
    { instrumentId: 'recd', quantity: 275073, price: 5.25, value: 1444133.25 },
    { instrumentId: 'selic', quantity: 1000, price: 5.6, value: 5600 },
  ],
  cash: 0,
  receivables: 817815.12,
  payables: 50000,
  quotas: 5537031,
  netAssets: 2217548.37,
  quotaValue: 0.4004943,
  ...extra,
});

const admin = (extra: Partial<AdminSide> = {}): AdminSide => ({
  lines: [
    {
      instrumentId: 'recd',
      block: 'cotas',
      description: 'RECD11',
      quantity: 275073,
      unitPrice: 5.25,
      marketValue: 1444133.25,
    },
    {
      instrumentId: 'selic',
      block: 'cotas',
      description: 'Tesouro Selic FI',
      quantity: 1000,
      unitPrice: 5.6,
      marketValue: 5600,
    },
  ],
  receivables: 817815.12,
  payables: 50000,
  quotaCount: 5537031,
  quotaValue: 0.4004943,
  netAssets: 2217548.37,
  ...extra,
});

const kinds = (b: BookSide, a: AdminSide) => reconcile(b, a, policy).map((x) => x.kind);

describe('reconcile (livro × administrador)', () => {
  it('quando os dois lados batem, não há quebra', () => {
    expect(reconcile(book(), admin(), policy)).toEqual([]);
  });

  it('a venda que o livro não conhece é quantidade divergente, com o tamanho em reais', () => {
    // 17/08/2026 no DAMA: o administrador traz 5.397 RECD11 a menos.
    const breaks = reconcile(
      book({
        lines: [
          { instrumentId: 'recd', quantity: 280470, price: 5.25, value: 1472467.5 },
          { instrumentId: 'selic', quantity: 1000, price: 5.6, value: 5600 },
        ],
      }),
      admin(),
      policy,
    );
    expect(breaks[0]).toMatchObject({
      kind: 'quantidade_divergente',
      key: 'posicao:recd',
      book: 280470,
      administrator: 275073,
      difference: -5397,
      financialImpact: -28334.25,
    });
  });

  it('soma os lotes do administrador antes de comparar (armadilha 1)', () => {
    const lots = admin();
    lots.lines = [
      { ...lots.lines[0], quantity: 200000, marketValue: 1050000 },
      { ...lots.lines[0], quantity: 75073, marketValue: 394133.25 },
      lots.lines[1],
    ];
    expect(reconcile(book(), lots, policy)).toEqual([]);
  });

  it('ativo de um lado só e linha sem instrumento são quebras diferentes', () => {
    const a = admin();
    a.lines = [
      a.lines[0],
      {
        instrumentId: null,
        block: 'cotas',
        description: 'Emissor 41778415000178',
        quantity: 19875.76,
        unitPrice: 100.94,
        marketValue: 2006259.21,
      },
      {
        instrumentId: 'vvri',
        block: 'cotas',
        description: 'VVRI11',
        quantity: 10,
        unitPrice: 9,
        marketValue: 90,
      },
    ];
    const breaks = reconcile(book(), a, policy, new Map([['selic', 'Tesouro Selic FI']]));
    expect(breaks.map((b) => b.kind)).toEqual(
      expect.arrayContaining([
        'linha_sem_instrumento',
        'ativo_so_no_administrador',
        'ativo_so_no_livro',
      ]),
    );
    expect(breaks.find((b) => b.kind === 'ativo_so_no_livro')?.label).toBe('Tesouro Selic FI');
  });

  it('com a quantidade batendo, o preço que diverge é quebra de preço', () => {
    // 03 a 05/08/2026: o BTG marcou a Senior V com a cota da Mezanino I.
    const b = book({
      lines: [{ instrumentId: 'senior', quantity: 19875.76, price: 100.93911921, value: 2006237 }],
    });
    const a = admin({
      lines: [
        {
          instrumentId: 'senior',
          block: 'cotas',
          description: 'FII HIGH Senior V',
          quantity: 19875.76,
          unitPrice: 120.57435997,
          marketValue: 2396507.04,
        },
      ],
    });
    const price = reconcile(b, a, policy).find((x) => x.kind === 'preco_divergente');
    expect(price?.financialImpact).toBeCloseTo(390265.33, 0);
  });

  it('caixa, a receber, a pagar, cotas, PL e cota têm cada um a sua quebra', () => {
    expect(
      kinds(
        book({ receivables: 0, payables: 0, quotas: 5000000, netAssets: 1, quotaValue: 0.3 }),
        admin(),
      ),
    ).toEqual([
      'a_receber_divergente',
      'a_pagar_divergente',
      'cotas_divergentes',
      'pl_divergente',
      'cota_divergente',
    ]);
    const withCash = admin();
    withCash.lines.push({
      instrumentId: null,
      block: 'caixa',
      description: 'Conta corrente',
      quantity: null,
      unitPrice: null,
      marketValue: 817815.12,
    });
    expect(kinds(book(), withCash)).toEqual(['caixa_divergente']);
  });

  it('a memória não abre o passivo: sem a receber e a pagar, não há o que comparar', () => {
    expect(
      kinds(book({ receivables: 1, payables: 2 }), admin({ receivables: null, payables: null })),
    ).toEqual([]);
  });

  it('respeita as folgas: R$ 1,00 ou 0,05% nos valores e 1 pb na cota', () => {
    expect(kinds(book({ netAssets: 2217548.37 + 900, quotaValue: 0.40049 }), admin())).toEqual([]);
    expect(kinds(book({ quotaValue: 0.4003 }), admin())).toEqual(['cota_divergente']);
  });
});

describe('sameDifference', () => {
  it('a quebra justificada vale enquanto a diferença for a mesma', () => {
    expect(sameDifference(301965.08, 301965.08, 'valor', policy)).toBe(true);
    expect(sameDifference(301965.08, 302000.5, 'valor', policy)).toBe(true);
    expect(sameDifference(301965.08, 350000, 'valor', policy)).toBe(false);
    expect(sameDifference(-5397, -5397, 'quantidade', policy)).toBe(true);
    expect(sameDifference(-5397, -6017, 'quantidade', policy)).toBe(false);
    expect(sameDifference(null, 1, 'valor', policy)).toBe(false);
  });
});
