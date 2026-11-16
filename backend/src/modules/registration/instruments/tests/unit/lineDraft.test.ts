import { describe, expect, it } from 'vitest';

import { draftFromLine } from '../../utils/lineDraft';

describe('rascunho do novo instrumento a partir da linha sem par', () => {
  it('CRI do XML: CETIP e ISIN viram identificadores, categoria sugerida pela sigla', () => {
    const draft = draftFromLine(
      {
        block: 'titprivado',
        description: 'CRI  HIGH  BRAVE  SR',
        code: '22G0893940',
        isin: 'BRIMWLCRICW3',
        issuerCnpj: '12.345.678/0001-95',
        source: 'xml_anbima',
      },
      new Set(),
    );
    expect(draft.name).toBe('CRI HIGH BRAVE SR');
    expect(draft.category).toBe('cri');
    expect(draft.issuerCnpj).toBe('12345678000195');
    expect(draft.identifiers.map((i) => `${i.kind}:${i.value}`)).toEqual([
      'isin:BRIMWLCRICW3',
      'cetip:22G0893940',
    ]);
  });

  it('o ISIN de classe da casa em título privado é descartado, não vira identificador', () => {
    const draft = draftFromLine(
      {
        block: 'titprivado',
        description: 'DEB XPTO',
        code: 'XPTO11',
        isin: 'BRHIGHCTF001',
        issuerCnpj: null,
        source: 'xml_anbima',
      },
      new Set(['BRHIGHCTF001']),
    );
    expect(draft.discardedIsin).toBe('BRHIGHCTF001');
    expect(draft.identifiers.some((i) => i.kind === 'isin')).toBe(false);
    expect(draft.category).toBe('debenture');
  });

  it('ISIN de preenchimento como descrição: sem nome e sem identificador', () => {
    const draft = draftFromLine(
      {
        block: 'cotas',
        description: 'BR0000000000',
        code: null,
        isin: 'BR0000000000',
        issuerCnpj: '41778415000178',
        source: 'xml_anbima',
      },
      new Set(),
    );
    expect(draft.name).toBe('');
    expect(draft.identifiers).toEqual([]);
    expect(draft.category).toBe('cota_fundo');
  });

  it('ação com ticker; sem emissor no arquivo, o emissor fica em branco', () => {
    const draft = draftFromLine(
      {
        block: 'acoes',
        description: 'PETR4',
        code: 'PETR4',
        isin: null,
        issuerCnpj: '',
        source: 'xml_anbima',
      },
      new Set(),
    );
    expect(draft.category).toBe('acao');
    expect(draft.issuerCnpj).toBeNull();
    expect(draft.identifiers).toEqual([{ kind: 'ticker', value: 'PETR4', source: null }]);
  });
});
