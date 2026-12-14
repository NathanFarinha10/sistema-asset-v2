import { describe, expect, it } from 'vitest';

import { safeFileName } from '../../lib/saveBlob';

describe('safeFileName', () => {
  it('tira acento, espaço e símbolo', () => {
    expect(safeFileName('Relatório / Gerencial — FII Ação')).toBe('Relatorio_Gerencial_FII_Acao');
  });

  it('limita o tamanho', () => {
    expect(safeFileName('a'.repeat(200)).length).toBe(80);
  });
});
