import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
vi.mock('@/shared/lib/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import {
  publishDailyPortfolio,
  readDailyXml,
  searchDailyInstruments,
  uploadDailyXml,
  uploadHistoricalXml,
  validateDailyPortfolio,
} from '../../services/dailyPortfolio.service';

const file = new File(['<xml/>'], 'carteira.xml', { type: 'text/xml' });
const statement = {
  versao: '1.0.0',
  data: '2026-11-12',
  data_anterior: null,
  leitura: ['O PL é de R$ 100,00.'],
  balanco: [
    {
      id: 'pl',
      rotulo: 'Patrimônio líquido',
      tipo: 'total',
      unidade: 'valor',
      anterior: null,
      atual: 100,
      variacao: null,
      peso: 1,
    },
  ],
  ponte: null,
  contas: [],
  composicao: [],
  posicoes: [],
  provisoes: { credito: 0, debito: 0, quantidade: 0, itens: [] },
};
const snapshot = {
  pl: 100,
  cota: 1,
  cotas: 100,
  a_receber: 0,
  a_pagar: 0,
  linhas: [],
  verificacoes: [],
};

describe('serviço da Nova Carteira', () => {
  beforeEach(() => apiFetch.mockReset());

  it('lê a data do XML sem guardar nada', async () => {
    apiFetch.mockResolvedValue({
      arquivo: 'carteira.xml',
      carteiras: [
        {
          data: '2026-11-12',
          nome: 'FUNDO',
          pl: 100,
          cota: 1,
          cotas: 100,
          linhas: 3,
          pronta: true,
          data_futura: false,
          fecha: true,
          problemas: [],
          situacao: null,
        },
      ],
    });
    const result = await readDailyXml('classe-1', file);
    expect(result.carteiras[0].data).toBe('2026-11-12');
    const [url, options] = apiFetch.mock.calls[0];
    expect(url).toBe('/investment/ingestion/daily/xml/read?classe=classe-1');
    expect(options.body).toBeInstanceOf(FormData);
  });

  it('guarda o XML na data confirmada; a carteira manual leva o modo e a data de origem', async () => {
    apiFetch.mockResolvedValue({ id: 'revisao', data: '2026-11-12' });
    await uploadDailyXml('classe-1', '2026-11-12', file);
    expect(apiFetch.mock.calls[0][0]).toBe(
      '/investment/ingestion/daily/xml?classe=classe-1&data=2026-11-12&modo=xml'
    );
    await uploadDailyXml('classe-1', '2026-11-12', file, { manual: true, dataXml: '2026-10-01' });
    expect(apiFetch.mock.calls[1][0]).toBe(
      '/investment/ingestion/daily/xml?classe=classe-1&data=2026-11-12&modo=manual&data_xml=2026-10-01'
    );
  });

  it('o lote histórico envia um arquivo por chamada', async () => {
    apiFetch.mockResolvedValue({
      arquivo: 'carteira.xml',
      resultados: [
        {
          data: '2025-01-02',
          situacao: 'publicada',
          mensagem: 'ok',
          pl: 100,
          cota: 1,
          fecha: true,
        },
        {
          data: '2025-01-03',
          situacao: 'ignorada',
          mensagem: 'já publicada',
          pl: null,
          cota: null,
          fecha: false,
        },
      ],
    });
    const result = await uploadHistoricalXml('classe-1', file);
    expect(result.resultados.map((item) => item.situacao)).toEqual(['publicada', 'ignorada']);
    expect(apiFetch.mock.calls[0][0]).toBe(
      '/investment/ingestion/daily/historical?classe=classe-1'
    );
  });

  it('valida e devolve o demonstrativo junto do consolidado', async () => {
    apiFetch.mockResolvedValue({
      consolidado: snapshot,
      demonstrativo: statement,
      movimentacoes: { sugestoes: [], boletas: [] },
    });
    const result = await validateDailyPortfolio('revisao', { ajustes: [], versao: 'v1' });
    expect(result.demonstrativo.balanco[0].atual).toBe(100);
    expect(apiFetch.mock.calls[0][0]).toBe('/investment/ingestion/daily/reviews/revisao/preview');
  });

  it('publica direto, sem pedido de aprovação, e o motivo é opcional', async () => {
    apiFetch.mockResolvedValue({ carteira_id: 'posicao' });
    await expect(publishDailyPortfolio('revisao', { ajustes: [], versao: 'v1' })).resolves.toBe(
      'posicao'
    );
    const [url, options] = apiFetch.mock.calls[0];
    expect(url).toBe('/investment/ingestion/daily/reviews/revisao/publish');
    expect(JSON.parse(options.body)).toEqual({ ajustes: [], versao: 'v1' });
  });

  it('busca ativos do cadastro e mostra até dois identificadores', async () => {
    apiFetch.mockResolvedValue({
      instrumentos: [
        {
          id: 'i1',
          nome: 'CRI TESTE',
          categoria: 'cri',
          identificadores: [
            { tipo: 'rotulo_fonte', valor: 'x' },
            { tipo: 'isin', valor: 'BRTESTE00001' },
            { tipo: 'codigo', valor: '22A0001' },
            { tipo: 'ticker', valor: 'EXTRA' },
          ],
        },
        { id: 'i2', nome: 'SEM ID', categoria: 'acao', identificadores: [] },
      ],
    });
    const options = await searchDailyInstruments('cri');
    expect(options).toEqual([
      { id: 'i1', label: 'CRI TESTE', detail: 'BRTESTE00001 · 22A0001' },
      { id: 'i2', label: 'SEM ID', detail: 'acao' },
    ]);
    expect(apiFetch.mock.calls[0][0]).toBe('/registration/instruments?busca=cri&por_pagina=20');
  });
});
