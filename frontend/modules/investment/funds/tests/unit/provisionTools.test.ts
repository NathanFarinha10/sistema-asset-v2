import { describe, expect, it } from 'vitest';

import type { ProvisionLineRow, ProvisionStatus } from '../../schemas/funds.schemas';
import { aliasOf, filterProvisionLines } from '../../utils/provisionTools';

const line = (code: string, situacao: ProvisionStatus | null): ProvisionLineRow => ({
  chave: `${code}|D||0`,
  codigo: code,
  apelido: null,
  sentido: 'D',
  data: null,
  valor: 1,
  valor_anterior: 1,
  variacao: 0,
  variacao_pct: 0,
  situacao,
});

const rows = [
  line('1', 'entrou'),
  line('2', 'saiu'),
  line('3', 'alterado'),
  line('4', 'igual'),
  line('5', 'alterado'),
];

describe('filtro das provisões', () => {
  it('"Todas as Alterações" tira só o que ficou igual', () => {
    expect(filterProvisionLines(rows, 'mudou').map((r) => r.codigo)).toEqual(['1', '2', '3', '5']);
  });

  it('entradas, saídas e variações pela situação', () => {
    expect(filterProvisionLines(rows, 'entrou').map((r) => r.codigo)).toEqual(['1']);
    expect(filterProvisionLines(rows, 'saiu').map((r) => r.codigo)).toEqual(['2']);
    expect(filterProvisionLines(rows, 'alterado').map((r) => r.codigo)).toEqual(['3', '5']);
  });

  it('"Todos" mantém tudo, na ordem da API', () => {
    expect(filterProvisionLines(rows, 'todos')).toBe(rows);
  });

  it('sem situação (sem carteira anterior), "Todas as Alterações" não esconde nada', () => {
    const semAnterior = [line('1', null), line('2', null)];
    expect(filterProvisionLines(semAnterior, 'mudou')).toHaveLength(2);
  });
});

describe('identificação do código', () => {
  it('o que acabou de ser salvo vale sobre o que a API trouxe', () => {
    expect(aliasOf('34', 'Taxa antiga', { '34': 'Taxa de gestão' })).toBe('Taxa de gestão');
  });

  it('limpar na tela (nulo) vale sobre a identificação da API', () => {
    expect(aliasOf('34', 'Taxa antiga', { '34': null })).toBeNull();
  });

  it('sem nada salvo, vale o da API', () => {
    expect(aliasOf('34', 'Taxa antiga', {})).toBe('Taxa antiga');
    expect(aliasOf('21', null, { '34': 'x' })).toBeNull();
  });

  it('a provisão sem código não tem identificação', () => {
    expect(aliasOf(null, 'qualquer', {})).toBeNull();
  });
});
