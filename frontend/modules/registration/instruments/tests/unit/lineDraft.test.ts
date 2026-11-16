import { describe, expect, it } from 'vitest';

import { lineDraftResponseSchema, parseLineDraftParams } from '../../schemas/lineDraft.schemas';

const POS = '2c0ad88a-4709-4b78-a57f-e43fdb317eba';
const ITEM = '7f1e2d3c-4b5a-4c6d-8e9f-0a1b2c3d4e5f';

describe('a pendência abre o Novo instrumento pela URL', () => {
  it('lê a carteira, a linha e a pendência', () => {
    expect(
      parseLineDraftParams(
        new URLSearchParams(`novo_da_carteira=${POS}&linha=14&pendencia=${ITEM}`)
      )
    ).toEqual({ novo_da_carteira: POS, linha: 14, pendencia: ITEM });
  });

  it('sem a pendência ainda abre; valor inválido é ignorado, nunca erro na tela', () => {
    expect(parseLineDraftParams(new URLSearchParams(`novo_da_carteira=${POS}&linha=2`))).toEqual({
      novo_da_carteira: POS,
      linha: 2,
      pendencia: null,
    });
    expect(parseLineDraftParams(new URLSearchParams('novo_da_carteira=x&linha=2'))).toBeNull();
    expect(parseLineDraftParams(new URLSearchParams(`novo_da_carteira=${POS}&linha=0`))).toBeNull();
    expect(parseLineDraftParams(new URLSearchParams(''))).toBeNull();
  });

  it('valida a resposta do rascunho', () => {
    const parsed = lineDraftResponseSchema.parse({
      rascunho: {
        nome: 'CRI HIGH BRAVE SR',
        categoria: 'cri',
        emissor_cnpj: null,
        identificadores: [{ tipo: 'cetip', valor: '22G0893940', fonte: null }],
        isin_descartado: null,
      },
      origem: {
        carteira_id: POS,
        linha: 14,
        fundo: 'FIDC HIGH BRAVE',
        data_carteira: '2026-11-13',
        fonte: 'xml_anbima',
        bloco: 'titprivado',
        descricao: 'CRI HIGH BRAVE SR',
        codigo: '22G0893940',
        isin: null,
        vencimento: '2027-01-10',
        indexador: 'IPCA',
        valor: 1250000,
        ja_casada: false,
      },
    });
    expect(parsed.rascunho.identificadores).toHaveLength(1);
  });
});
