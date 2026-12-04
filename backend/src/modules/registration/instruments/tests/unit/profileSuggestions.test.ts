import { describe, expect, it } from 'vitest';

import {
  buildSuggestions,
  firstVersion,
  fromCreditFact,
  fromFundHeader,
  fromPositionLine,
  indexerId,
} from '../../utils/profileSuggestions';

/**
 * Os blocos abaixo são linhas reais do XML do administrador (valores de uma carteira do sistema
 * anterior), reduzidas ao que a sugestão lê.
 */
const CRI_LINE = {
  block: 'titprivado',
  fields: {
    isin: 'BR0000000000',
    coupom: '11.24',
    codativo: '24A02407275',
    dtemissao: '2024-01-23',
    indexador: 'IAP',
    percindex: '100',
    puemissao: '366334.93',
    cnpjemissor: '32402502000135',
    dtvencimento: '2034-02-10',
  },
};

describe('os códigos de indexador do XML', () => {
  it('traduz o leiaute ANBIMA e não inventa o que não conhece', () => {
    expect(indexerId('IAP')).toBe('ipca');
    expect(indexerId('IGM')).toBe('igpm');
    expect(indexerId('SEL')).toBe('selic');
    expect(indexerId('DI1')).toBe('cdi');
    expect(indexerId(' pre ')).toBe('pre');
    expect(indexerId('XYZ')).toBeUndefined();
    expect(indexerId(null)).toBeUndefined();
  });
});

describe('sugestões a partir das linhas do XML', () => {
  it('título privado: emissão, vencimento, indexador, spread, % e valor de emissão', () => {
    expect(fromPositionLine(CRI_LINE)).toEqual({
      data_emissao: '2024-01-23',
      data_vencimento: '2034-02-10',
      indexador: 'ipca',
      taxa: 11.24,
      percentual_indice: 100,
      valor_unitario_emissao: 366334.93,
    });
  });

  it('zero no campo numérico é ausência, e prefixado não leva % do indexador', () => {
    const line = {
      block: 'titprivado',
      fields: { indexador: 'PRE', coupom: '0', percindex: '100', dtvencimento: '00000000' },
    };
    expect(fromPositionLine(line)).toEqual({
      data_emissao: undefined,
      data_vencimento: undefined,
      indexador: 'pre',
      taxa: undefined,
      percentual_indice: undefined,
      valor_unitario_emissao: undefined,
    });
  });

  it('título público: o código é o do tipo (210100 é LFT), e LFT não tem cupom', () => {
    const lft = {
      block: 'titpublico',
      fields: {
        codativo: '210100',
        coupom: '3.94',
        indexador: 'SEL',
        dtemissao: '2021-07-02',
        dtvencimento: '2027-09-01',
      },
    };
    expect(fromPositionLine(lft)).toMatchObject({
      tipo_titulo: 'lft',
      indexador: 'selic',
      cupom: undefined,
      data_vencimento: '2027-09-01',
    });
    const ntnb = {
      block: 'titpublico',
      fields: { codativo: '760199', coupom: '6', indexador: 'IAP' },
    };
    expect(fromPositionLine(ntnb)).toMatchObject({
      tipo_titulo: 'ntn_b',
      cupom: 6,
      indexador: 'ipca',
    });
  });

  it('ação: espécie pelo final do código; opção: tipo, ativo e exercício pela série', () => {
    expect(fromPositionLine({ block: 'acoes', fields: { codativo: 'ETER3' } })).toEqual({
      especie: 'on',
      bolsa: 'b3',
      moeda: 'BRL',
    });
    expect(fromPositionLine({ block: 'acoes', fields: { codativo: 'PETR4' } })).toMatchObject({
      especie: 'pn',
    });
    expect(fromPositionLine({ block: 'acoes', fields: { codativo: 'BPAC11' } })).toMatchObject({
      especie: 'unit',
    });
    expect(fromPositionLine({ block: 'acoes', fields: { codativo: 'AAPL34' } })).toMatchObject({
      especie: 'bdr',
    });
    expect(fromPositionLine({ block: 'acoes', fields: { codativo: 'XPTO' } })).toEqual({
      especie: undefined,
      bolsa: undefined,
      moeda: undefined,
    });
    const option = {
      block: 'opcoesacoes',
      fields: {
        codativo: 'BOVAC187',
        ativobase: 'bova11',
        precoexercicio: '187',
        dtvencimento: '2026-03-20',
      },
    };
    expect(fromPositionLine(option)).toEqual({
      ativo_objeto: 'BOVA11',
      preco_exercicio: 187,
      data_vencimento: '2026-03-20',
      tipo_opcao: 'call',
    });
    expect(
      fromPositionLine({ block: 'opcoesacoes', fields: { codativo: 'PETRQ300' } }),
    ).toMatchObject({ tipo_opcao: 'put' });
  });

  it('cota, imóvel e bloco que não tem sugestão', () => {
    expect(fromPositionLine({ block: 'cotas', fields: { cnpjfundo: '09215250000113' } })).toEqual({
      cnpj_fundo: '09215250000113',
    });
    expect(
      fromPositionLine({
        block: 'imoveis',
        fields: {
          logradouro: 'Rua A',
          numero: '10',
          cidade: 'Jundiaí',
          estado: 'sp',
          cep: '13200-000',
          nomecomercial: 'Bella',
        },
      }),
    ).toEqual({
      endereco: 'Rua A, 10',
      cidade: 'Jundiaí',
      uf: 'SP',
      cep: '13200000',
      empreendimento: 'Bella',
    });
    expect(fromPositionLine({ block: 'caixa', fields: { saldo: '10' } })).toEqual({});
  });

  it('o header do fundo investido traz gestor, administrador e custodiante', () => {
    expect(
      fromFundHeader({
        managerName: 'High Gestora',
        administratorName: ' BTG ',
        custodianName: null,
      }),
    ).toEqual({ gestor: 'High Gestora', administrador: 'BTG', custodiante: undefined });
  });

  it('a servicer traz o contrato da CCI', () => {
    expect(
      fromCreditFact({
        debtorName: 'Construtora X',
        rate: 9.5,
        indexer: 'IPCA',
        maturity: '2031-05-10',
        issuedAmount: 1500000,
        amortization: 'PRICE',
      }),
    ).toEqual({
      devedor: 'Construtora X',
      taxa: 9.5,
      indexador: 'ipca',
      data_vencimento: '2031-05-10',
      montante_emitido: 1500000,
      amortizacao: 'price',
    });
  });
});

describe('juntar as fontes numa sugestão por campo', () => {
  const xml = {
    source: 'xml_anbima',
    refDate: '2026-05-29',
    values: fromPositionLine(CRI_LINE),
  };

  it('só entra o que o tipo de ativo tem, com a fonte e o dia de cada campo', () => {
    const picked = buildSuggestions('cri', [xml], {});
    expect(picked.indexador).toEqual({
      value: 'ipca',
      source: 'xml_anbima',
      refDate: '2026-05-29',
    });
    expect(picked.taxa?.value).toBe(11.24);
    expect(picked.data_vencimento?.value).toBe('2034-02-10');
    // O CRI não tem `tipo_titulo`; a debênture, sim, mas nada o traz.
    expect(Object.keys(picked)).not.toContain('tipo_titulo');
  });

  it('a servicer vence o XML no campo que os dois trazem; o resto vem de cada um', () => {
    const servicer = {
      source: 'servicer',
      refDate: '2026-04-30',
      values: fromCreditFact({
        debtorName: 'Construtora X',
        rate: 9.5,
        indexer: null,
        maturity: null,
        issuedAmount: null,
        amortization: null,
      }),
    };
    const picked = buildSuggestions('cci', [servicer, xml], {});
    expect(picked.taxa).toEqual({ value: 9.5, source: 'servicer', refDate: '2026-04-30' });
    expect(picked.devedor?.source).toBe('servicer');
    expect(picked.indexador?.source).toBe('xml_anbima');
  });

  it('valor que o catálogo recusa não vira sugestão (CNPJ de zeros, fora da faixa)', () => {
    const picked = buildSuggestions(
      'cota_fii',
      [
        { source: 'xml_anbima', refDate: '2026-05-29', values: { cnpj_fundo: '00000000000000' } },
        { source: 'xml_anbima', refDate: '2026-05-29', values: { gestor: 'High' } },
      ],
      {},
    );
    expect(picked.cnpj_fundo).toBeUndefined();
    expect(picked.gestor?.value).toBe('High');
    const range = buildSuggestions(
      'cri',
      [{ source: 'xml_anbima', refDate: '2026-05-29', values: { percentual_indice: 99999 } }],
      {},
    );
    expect(range.percentual_indice).toBeUndefined();
  });

  it('o % do indexador sai quando o indexador, o sugerido ou o já salvo, é prefixado', () => {
    const values = { indexador: 'pre', percentual_indice: 100, taxa: 13.5 };
    const source = { source: 'xml_anbima', refDate: '2026-05-29', values };
    const picked = buildSuggestions('cri', [source], {});
    expect(picked.percentual_indice).toBeUndefined();
    expect(picked.taxa?.value).toBe(13.5);
    const saved = buildSuggestions('cri', [{ ...source, values: { percentual_indice: 100 } }], {
      indexador: 'pre',
    });
    expect(saved.percentual_indice).toBeUndefined();
  });
});

describe('a primeira versão da ficha, montada pela carga', () => {
  const now = new Date('2026-12-04T12:00:00.000Z');
  const xml = {
    source: 'xml_anbima',
    refDate: '2026-05-29',
    values: fromPositionLine(CRI_LINE),
  };

  it('grava cada campo com a fonte que o trouxe, sem autor e na hora da carga', () => {
    const first = firstVersion('cri', [xml], now);
    expect(first?.fields).toMatchObject({ indexador: 'ipca', taxa: 11.24 });
    expect(first?.fieldSources.taxa).toEqual({
      fonte: 'xml_anbima',
      autor: null,
      em: '2026-12-04T12:00:00.000Z',
    });
  });

  it('com duas fontes, cada campo guarda a fonte que venceu', () => {
    const servicer = {
      source: 'servicer',
      refDate: '2026-04-30',
      values: fromCreditFact({
        debtorName: 'Construtora X',
        rate: 9.5,
        indexer: null,
        maturity: null,
        issuedAmount: null,
        amortization: null,
      }),
    };
    const first = firstVersion('cci', [servicer, xml], now);
    expect(first?.fields.taxa).toBe(9.5);
    expect(first?.fieldSources.taxa.fonte).toBe('servicer');
    expect(first?.fieldSources.indexador.fonte).toBe('xml_anbima');
  });

  it('sem nada que o catálogo aceite, não há primeira versão', () => {
    expect(firstVersion('cri', [], now)).toBeNull();
    const refused = {
      source: 'xml_anbima',
      refDate: '2026-05-29',
      values: { percentual_indice: 99999 },
    };
    expect(firstVersion('cri', [refused], now)).toBeNull();
  });

  it('a ficha que o catálogo recusaria (emissão depois do vencimento) não entra', () => {
    const inverted = {
      source: 'xml_anbima',
      refDate: '2026-05-29',
      values: { data_emissao: '2035-01-01', data_vencimento: '2034-02-10' },
    };
    expect(firstVersion('cri', [inverted], now)).toBeNull();
  });
});
