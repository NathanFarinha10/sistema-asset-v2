import { describe, expect, it } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import {
  batchesInScope,
  paymentsFunds,
  servicerPlanFunds,
  touchesOutOfScope,
  vehicleFundIndex,
} from '../../utils/fileScope';
import type { KnownCredit, ServicerPlan } from '../../utils/servicerIngestion';
import type { ServicerRow } from '../../utils/servicerSheet';

/** O plano só com o que o escopo lê: os efeitos do arquivo. */
const plan = (parts: Partial<ServicerPlan>): ServicerPlan =>
  ({ items: [], unmatched: [], absent: [], newVehicles: [], ...parts }) as ServicerPlan;

const item = (vehicle: string | null) =>
  ({ fact: { vehicle } }) as unknown as ServicerPlan['items'][number];
const row = (vehicle: string | null) => ({ vehicle }) as unknown as ServicerRow;
const absentCredit = (vehicle: string | null, corrected?: string) =>
  ({
    facts: [{ vehicle }],
    corrections: corrected ? [{ field: 'vehicle', value: corrected }] : [],
  }) as unknown as KnownCredit;

const INDEX = vehicleFundIndex([
  { name: 'Veículo A', fundId: 'fa' },
  { name: 'Veículo B', fundId: 'fb' },
  { name: 'Veículo órfão', fundId: null },
]);

describe('o fundo de cada efeito do arquivo da servicer', () => {
  it('a CCI do arquivo vale pelo fundo do veículo, sem diferença de caixa', () => {
    expect(
      servicerPlanFunds(plan({ items: [item('veículo a'), item('Veículo B')] }), INDEX),
    ).toEqual(['fa', 'fb']);
  });

  it('a CCI ausente do arquivo conta: a correção do analista vence o último fato', () => {
    const funds = servicerPlanFunds(
      plan({ absent: [absentCredit('Veículo A'), absentCredit('Veículo A', 'Veículo B')] }),
      INDEX,
    );
    expect(funds).toEqual(['fa', 'fb']);
  });

  it('linha sem cadastro vale pelo veículo da linha; sem veículo, não tem fundo', () => {
    expect(servicerPlanFunds(plan({ unmatched: [row('Veículo A'), row(null)] }), INDEX)).toEqual([
      'fa',
      null,
    ]);
  });

  it('veículo desconhecido, sem fundo e veículo novo não têm fundo', () => {
    const funds = servicerPlanFunds(
      plan({
        items: [item('Veículo inexistente'), item('Veículo órfão')],
        newVehicles: ['Veículo inexistente'],
      }),
      INDEX,
    );
    expect(funds).toEqual([null, null, null]);
  });
});

describe('o fundo de cada veículo do arquivo de pagamentos', () => {
  it('um fundo por veículo conhecido, sem repetir', () => {
    const facts = [
      { vehicle: 'Veículo A' },
      { vehicle: 'veículo a' },
      { vehicle: 'Veículo B' },
      { vehicle: 'Veículo órfão' },
    ];
    expect(paymentsFunds(facts, INDEX)).toEqual(['fa', 'fb', null]);
  });

  it('o veículo que o cadastro não conhece não é gravado, então não conta', () => {
    expect(paymentsFunds([{ vehicle: 'Veículo inexistente' }], INDEX)).toEqual([]);
  });
});

describe('algum efeito cai fora do escopo?', () => {
  it('quem vê todas (conjunto nulo) nunca é barrado, nem pelo efeito sem fundo', () => {
    expect(touchesOutOfScope(['fa', 'fb', null], null)).toBe(false);
  });

  it('todos os efeitos no escopo passam', () => {
    expect(touchesOutOfScope(['fa', 'fa'], new Set(['fa']))).toBe(false);
    expect(touchesOutOfScope([], new Set(['fa']))).toBe(false);
  });

  it('um fundo de fora, ou um efeito sem fundo, barra o arquivo inteiro', () => {
    expect(touchesOutOfScope(['fa', 'fb'], new Set(['fa']))).toBe(true);
    expect(touchesOutOfScope(['fa', null], new Set(['fa']))).toBe(true);
  });

  it('quem não tem vínculo nenhum é barrado por qualquer efeito', () => {
    expect(touchesOutOfScope(['fa'], new Set())).toBe(true);
  });
});

describe('o histórico de lotes por gestora', () => {
  const batches = [
    { id: '1', importedBy: 'u1' },
    { id: '2', importedBy: 'u2' },
    { id: '3', importedBy: null },
  ];
  const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['11111111000111'] };
  const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };

  it('quem não vê todas só enxerga o que enviou', () => {
    expect(batchesInScope(batches, MEMBER).map((b) => b.id)).toEqual(['1']);
  });

  it('quem vê todas, e a leitura interna sem escopo, enxergam tudo', () => {
    expect(batchesInScope(batches, ALL)).toHaveLength(3);
    expect(batchesInScope(batches, undefined)).toHaveLength(3);
  });
});
