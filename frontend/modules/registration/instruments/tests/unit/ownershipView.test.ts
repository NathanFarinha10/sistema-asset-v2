import { describe, expect, it } from 'vitest';

import type { HoldingNode, InstrumentOwnership } from '../../schemas/ownership.schemas';
import {
  draftSum,
  emptyHolder,
  flattenHoldings,
  formatStake,
  parseStake,
  toDrafts,
  toPayload,
  type HolderDraft,
} from '../../utils/ownershipView';

const draft = (over: Partial<HolderDraft>): HolderDraft => ({ ...emptyHolder(), ...over });

describe('formatStake', () => {
  it('mostra até quatro casas, sem zeros sobrando (look-through de 0,0798%)', () => {
    expect(formatStake(0.0798)).toBe('0,0798%');
    expect(formatStake(50)).toBe('50%');
    expect(formatStake(87.04)).toBe('87,04%');
  });

  it('ausente não é zero', () => {
    expect(formatStake(null)).toBe('—');
    expect(formatStake(0)).toBe('0%');
  });
});

describe('parseStake', () => {
  it('lê vírgula e ponto decimal, como a planilha traz', () => {
    expect(parseStake('0,3')).toBe(0.3);
    expect(parseStake('0.3')).toBe(0.3);
    expect(parseStake('99,8%')).toBe(99.8);
  });

  it('com vírgula, o ponto é de milhar', () => {
    expect(parseStake('1.000,5')).toBe(1000.5);
  });

  it('vazio ou ilegível dá NaN', () => {
    expect(parseStake('')).toBeNaN();
    expect(parseStake('abc')).toBeNaN();
  });
});

describe('flattenHoldings', () => {
  const tree: HoldingNode[] = [
    {
      instrumento_id: 'tgh',
      nome: 'TGH',
      categoria: 'participacao',
      percentual: null,
      percentual_efetivo: null,
      detem: [
        {
          instrumento_id: 'bgreat',
          nome: 'BGreat',
          categoria: 'participacao',
          percentual: 50,
          percentual_efetivo: null,
          detem: [],
        },
      ],
    },
  ];

  it('desce a cadeia com a profundidade para o recuo', () => {
    const rows = flattenHoldings(tree);
    expect(rows.map((r) => [r.node.nome, r.depth])).toEqual([
      ['TGH', 0],
      ['BGreat', 1],
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(2);
  });
});

describe('toPayload', () => {
  it('monta o que vai para a API e ignora a linha totalmente vazia', () => {
    const result = toPayload([
      draft({ mode: 'name', name: ' SOMOS ', pct: '10' }),
      draft({
        mode: 'instrument',
        instrument: { id: 'tgh-id', label: 'TGH' },
        pct: '50,5',
      }),
      draft({}),
    ]);
    expect(result).toEqual({
      ok: true,
      payload: [
        { instrumento_id: null, nome: 'SOMOS', percentual: 10 },
        { instrumento_id: 'tgh-id', nome: null, percentual: 50.5 },
      ],
    });
  });

  it('sócio sem percentual segue como não informado, nunca zero', () => {
    const result = toPayload([draft({ mode: 'name', name: 'PARTINI' })]);
    expect(result).toEqual({
      ok: true,
      payload: [{ instrumento_id: null, nome: 'PARTINI', percentual: null }],
    });
  });

  it('recusa sócio sem identidade e percentual fora de 0 a 100', () => {
    expect(toPayload([draft({ mode: 'instrument', pct: '10' })])).toMatchObject({ ok: false });
    expect(toPayload([draft({ mode: 'name', pct: '10' })])).toMatchObject({ ok: false });
    expect(toPayload([draft({ mode: 'name', name: 'A', pct: '0' })])).toMatchObject({ ok: false });
    expect(toPayload([draft({ mode: 'name', name: 'A', pct: '101' })])).toMatchObject({
      ok: false,
    });
  });

  it('o instrumento escolhido some se a linha foi trocada para só o nome', () => {
    const result = toPayload([
      draft({ mode: 'name', name: 'X', instrument: { id: 'velho', label: 'Velho' }, pct: '5' }),
    ]);
    expect(result).toEqual({
      ok: true,
      payload: [{ instrumento_id: null, nome: 'X', percentual: 5 }],
    });
  });
});

describe('draftSum e toDrafts', () => {
  it('soma só o que foi digitado', () => {
    expect(draftSum([draft({ pct: '10' }), draft({ pct: '' }), draft({ pct: '0,5' })])).toBe(10.5);
  });

  it('o quadro vigente volta como linhas editáveis', () => {
    const ownership: InstrumentOwnership = {
      quadro: {
        socios: [
          { instrumento_id: 'a', nome: 'TGH', categoria: 'participacao', percentual: 50 },
          { instrumento_id: null, nome: 'SOMOS', categoria: null, percentual: null },
        ],
        soma: 50,
        sem_percentual: 1,
        falta_para_100: null,
        vigente_desde: '2026-11-24',
        fonte: 'sistema_anterior',
        observacao: null,
      },
      detem: [],
      historico: [],
    };
    expect(toDrafts(ownership)).toEqual([
      {
        mode: 'instrument',
        instrument: { id: 'a', label: 'TGH', detail: null },
        name: '',
        pct: '50',
      },
      { mode: 'name', instrument: null, name: 'SOMOS', pct: '' },
    ]);
  });
});
