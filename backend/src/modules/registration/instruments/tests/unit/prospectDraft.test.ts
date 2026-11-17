import { describe, expect, it } from 'vitest';

import { draftFromProspect } from '../../utils/prospectDraft';

const base = {
  id: 'p1',
  track: 'credito',
  title: 'CRI Securitizadora X 2030',
  category: 'cri',
  desk: 'credito',
  counterpartyCnpj: '11222333000181',
  code: null as string | null,
  instrumentId: null,
};

describe('Novo instrumento a partir de um ativo de Novos Ativos', () => {
  it('leva nome, categoria, mesa, emissor e o código CETIP como identificador', () => {
    expect(draftFromProspect({ ...base, code: 'cri24a0001' })).toEqual({
      prospectId: 'p1',
      name: 'CRI Securitizadora X 2030',
      category: 'cri',
      desk: 'credito',
      issuerCnpj: '11222333000181',
      identifiers: [{ kind: 'cetip', value: 'CRI24A0001' }],
    });
  });

  it('reconhece o ISIN e ignora o de preenchimento (regra de dado 2)', () => {
    expect(draftFromProspect({ ...base, code: 'BRRBRACRI4Z1' }).identifiers).toEqual([
      { kind: 'isin', value: 'BRRBRACRI4Z1' },
    ]);
    expect(draftFromProspect({ ...base, code: 'BR0000000000' }).identifiers).toEqual([]);
  });

  it('nos fundos, o CNPJ digitado é o do gestor: não vira emissor nem identificador', () => {
    const d = draftFromProspect({
      ...base,
      track: 'fundos',
      category: 'cota_fidc',
      code: '41778415000178',
    });
    expect(d.issuerCnpj).toBeNull();
    expect(d.identifiers).toEqual([]);
  });
});
