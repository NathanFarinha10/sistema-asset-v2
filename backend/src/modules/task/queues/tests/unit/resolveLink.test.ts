import { describe, expect, it } from 'vitest';

import { pendencyLink } from '../../utils/resolveLink';

describe('onde se resolve a pendência', () => {
  it('o papel sem cadastro abre o Novo instrumento com a carteira, a linha e a pendência', () => {
    expect(
      pendencyLink({
        id: 'item-1',
        kind: 'linha_sem_par',
        subjectId: 'pos-9',
        details: { caminho: 'fundo[2]/linha[14]' },
      }),
    ).toBe('/cadastro/instrumentos?novo_da_carteira=pos-9&linha=14&pendencia=item-1');
  });

  it('sem a linha no caminho, fica a página do tipo', () => {
    expect(pendencyLink({ id: 'i', kind: 'linha_sem_par', subjectId: 'pos', details: {} })).toBe(
      '/cadastro/instrumentos',
    );
    expect(pendencyLink({ id: 'i', kind: 'emissor_sem_nome', subjectId: 'x', details: null })).toBe(
      '/cadastro/emissores',
    );
  });

  it('tipo desconhecido não tem onde resolver', () => {
    expect(pendencyLink({ id: 'i', kind: 'outro', subjectId: null, details: null })).toBeNull();
  });
});
