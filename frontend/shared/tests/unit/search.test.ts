import { describe, expect, it } from 'vitest';

import { normalizeForSearch, searchItems, type SearchItem } from '@/shared/utils/search';

const items: SearchItem[] = [
  { id: '1', label: 'Fundos', group: 'Telas', href: '/operacao/fundos', keywords: 'Operação' },
  { id: '2', label: 'Fundo Exemplo FIM', group: 'Fundos', href: '/f/fundo-exemplo' },
  { id: '3', label: 'Reconciliação', group: 'Telas', href: '/operacao/backoffice/reconciliacao' },
  {
    id: '4',
    label: 'CRI Exemplo',
    group: 'Ativos',
    href: '/a/cri-exemplo',
    keywords: 'BRXXXCRI0001',
  },
];

describe('busca global', () => {
  it('ignora acento e caixa', () => {
    expect(normalizeForSearch('  Operação ')).toBe('operacao');
    expect(searchItems(items, 'reconciliacao').map((item) => item.id)).toEqual(['3']);
  });

  it('acha pelas palavras-chave (ISIN, seção)', () => {
    expect(searchItems(items, 'brxxxcri').map((item) => item.id)).toEqual(['4']);
    expect(searchItems(items, 'fundos operacao').map((item) => item.id)).toEqual(['1']);
  });

  it('põe primeiro o que começa pela busca', () => {
    expect(searchItems(items, 'exemplo').map((item) => item.id)).toEqual(['2', '4']);
    expect(searchItems(items, 'fundo').map((item) => item.id)).toEqual(['1', '2']);
  });

  it('busca vazia devolve os primeiros itens', () => {
    expect(searchItems(items, '   ', 2)).toHaveLength(2);
  });
});
