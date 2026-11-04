import { describe, expect, it } from 'vitest';

import { planIssuerLoad, type LegacyIssuer } from '../../utils/initialLoad';

const issuer = (overrides: Partial<LegacyIssuer>): LegacyIssuer => ({
  cnpj: '32402502000135',
  nome_conhecido: null,
  e_fundo_da_casa: false,
  papeis: [
    {
      chave: '24A02407319',
      descricao: '24A02407319',
      classe_anbima: 'titprivado',
      fontes: ['xml_anbima'],
    },
  ],
  ...overrides,
});

describe('carga inicial de emissores', () => {
  it('o fundo da casa entra com o nome e a ligação ao fundo', () => {
    const plan = planIssuerLoad(
      [issuer({ cnpj: '41778415000178', nome_conhecido: 'FII HIGH', e_fundo_da_casa: true })],
      new Map(),
    );
    expect(plan.issuers).toEqual([
      {
        cnpj: '41778415000178',
        name: 'FII HIGH',
        nameSource: 'sistema_anterior',
        houseFundCnpj: '41778415000178',
        instrumentCount: 1,
      },
    ]);
    expect(plan.pendencies).toEqual([]);
  });

  it('o nome do prestador de um fundo serve quando o CNPJ é o mesmo (Vórtx)', () => {
    const plan = planIssuerLoad(
      [issuer({ cnpj: '22610500000188' })],
      new Map([['22610500000188', { name: 'VORTX DTVM LTDA', source: 'prestador de fundo' }]]),
    );
    expect(plan.issuers[0]).toMatchObject({
      name: 'VORTX DTVM LTDA',
      nameSource: 'prestador de fundo',
    });
  });

  it('emissor sem nome em lugar nenhum vira pendência, nunca nome inventado', () => {
    const plan = planIssuerLoad([issuer({})], new Map());
    expect(plan.issuers[0].name).toBeNull();
    expect(plan.pendencies).toEqual([
      { kind: 'emissor_sem_nome', cnpj: '32402502000135', instrumentCount: 1 },
    ]);
  });
});
