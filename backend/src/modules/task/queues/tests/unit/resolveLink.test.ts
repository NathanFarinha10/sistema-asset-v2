import { describe, expect, it } from 'vitest';

import { opportunityLink, pendencyLink, structuringLink } from '../../utils/resolveLink';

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
      '/operacao/emissores',
    );
  });

  it('tipo desconhecido não tem onde resolver', () => {
    expect(pendencyLink({ id: 'i', kind: 'outro', subjectId: null, details: null })).toBeNull();
  });
});

describe('onde se abre a oportunidade entregue a uma fila', () => {
  it('abre a oportunidade na página da área', () => {
    expect(opportunityLink({ rota: '/oportunidades/investment-solutions' }, 'o-1')).toBe(
      '/oportunidades/investment-solutions?oportunidade=o-1',
    );
  });

  it('sem rota de Oportunidades, não leva a lugar nenhum', () => {
    expect(opportunityLink({ rota: 'https://fora' }, 'o-1')).toBeNull();
    expect(opportunityLink(null, 'o-1')).toBeNull();
  });
});

describe('onde se conclui a atividade da estruturação', () => {
  it('abre o fundo em estruturação na página da área', () => {
    expect(structuringLink({ rota: '/oportunidades/discricionarios' }, 'e-1')).toBe(
      '/oportunidades/discricionarios?aba=estruturacao&estruturacao=e-1',
    );
  });

  it('sem rota de Oportunidades, não leva a lugar nenhum', () => {
    expect(structuringLink({ rota: 'https://fora' }, 'e-1')).toBeNull();
    expect(structuringLink(null, 'e-1')).toBeNull();
  });
});
