import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiFetch } from '@/shared/lib/api';

import { searchRegistry } from '@/app/(hub)/_lib/registrySearch';

vi.mock('@/shared/lib/api', () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);

const answers: Record<string, unknown> = {
  '/registration/funds': {
    fundos: [{ id: 'f1', nome: 'FIDC HIGH BRAVE', cnpj: '66940344000199' }],
  },
  '/registration/instruments': {
    instrumentos: [
      { id: 'i1', nome: 'CCI HB 1', categoria: 'cci', identificadores: [{ valor: '22C1' }] },
      { id: 'i2', nome: 'CRI X', categoria: 'cri', identificadores: [] },
    ],
  },
  '/registration/issuers': { emissores: [{ id: 'e1', nome: null, cnpj: '11222333000181' }] },
  '/registration/people': {
    pessoas: [{ id: 'p1', nome: 'Ana Souza', nome_fantasia: null, papeis: ['cotista'] }],
  },
};

const pathOf = (url: string) => url.split('?')[0];

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (url: string) => answers[pathOf(url)]);
});

describe('busca global nos dados do Cadastro', () => {
  it('junta fundos, ativos, CCIs, emissores e pessoas, cada um com o seu destino', async () => {
    const items = await searchRegistry('high');
    expect(items.map((item) => [item.group, item.label])).toEqual([
      ['Fundos', 'FIDC HIGH BRAVE'],
      ['CCIs', 'CCI HB 1'],
      ['Ativos', 'CRI X'],
      ['Emissores', '11222333000181'],
      ['Pessoas', 'Ana Souza'],
    ]);
    expect(items[0].href).toBe('/operacao/fundos/f1/panorama');
    expect(items[1].href).toBe('/cadastro/instrumentos?instrumento=i1');
    expect(items[3].href).toBe('/cadastro/emissores?emissor=e1');
    expect(items[4].href).toBe('/cadastro/pessoas?pessoa=p1');
  });

  it('manda o termo na chamada de cada lista', async () => {
    await searchRegistry('  high  ');
    const urls = api.mock.calls.map(([url]) => String(url));
    expect(urls).toHaveLength(4);
    for (const url of urls) expect(url).toContain('busca=high');
  });

  it('menos de duas letras não consulta nada', async () => {
    expect(await searchRegistry('h')).toEqual([]);
    expect(await searchRegistry('   ')).toEqual([]);
    expect(api).not.toHaveBeenCalled();
  });

  it('a consulta que falha (sem permissão) some e as outras seguem', async () => {
    api.mockImplementation(async (url: string) => {
      if (pathOf(url) === '/registration/people') throw new Error('Sem permissão');
      return answers[pathOf(url)];
    });
    const items = await searchRegistry('high');
    expect(items.some((item) => item.group === 'Pessoas')).toBe(false);
    expect(items.some((item) => item.group === 'Fundos')).toBe(true);
  });

  it('resposta fora do formato é descartada, não quebra a busca', async () => {
    api.mockImplementation(async (url: string) =>
      pathOf(url) === '/registration/funds' ? { fundos: 'lixo' } : answers[pathOf(url)]
    );
    const items = await searchRegistry('high');
    expect(items.some((item) => item.group === 'Fundos')).toBe(false);
    expect(items.length).toBeGreaterThan(0);
  });
});
