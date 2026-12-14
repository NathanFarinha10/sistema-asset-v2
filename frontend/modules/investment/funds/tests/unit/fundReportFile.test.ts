import { describe, expect, it } from 'vitest';

import { fundReportFileName, fundReportQuery } from '../../utils/fundReportFile';

describe('fundReportQuery', () => {
  it('leva a data-base, o conhecimento e a classe escolhida', () => {
    const query = fundReportQuery('data=2026-12-08&conhecido=2026-12-10', 'abc');
    expect(query.get('data')).toBe('2026-12-08');
    expect(query.get('conhecido')).toBe('2026-12-10');
    expect(query.get('classe')).toBe('abc');
  });

  it('sem classe escolhida, deixa a API usar a que carrega a carteira', () => {
    expect(fundReportQuery('data=2026-12-08', null).has('classe')).toBe(false);
  });
});

describe('fundReportFileName', () => {
  it('tira acento e espaço do nome do fundo e da classe', () => {
    expect(fundReportFileName('FII Único São João', 'Classe Sênior', '2026-12-08')).toBe(
      'Relatorio_Gerencial_FII_Unico_Sao_Joao_Classe_Senior_2026-12-08.pdf'
    );
  });

  it('funciona sem classe nem data', () => {
    expect(fundReportFileName('DAMA', null, null)).toBe('Relatorio_Gerencial_DAMA.pdf');
  });
});
