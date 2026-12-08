import { describe, expect, it } from 'vitest';

import { toCsv } from '@/shared/lib/exportCsv';

describe('exportação em CSV', () => {
  const columns = [
    { title: 'Nome', value: (r: { n: string; v: number | null }) => r.n },
    { title: 'Valor', value: (r: { n: string; v: number | null }) => r.v },
  ];

  it('separa por ponto e vírgula e usa vírgula decimal', () => {
    expect(toCsv(columns, [{ n: 'Alfa', v: 1234.5 }])).toBe('Nome;Valor\r\nAlfa;1234,5');
  });

  it('deixa a célula vazia para nulo', () => {
    expect(toCsv(columns, [{ n: 'Beta', v: null }])).toBe('Nome;Valor\r\nBeta;');
  });

  it('protege aspas, separador e quebra de linha', () => {
    const csv = toCsv(columns, [{ n: 'A; "B"\nC', v: 1 }]);
    expect(csv).toBe('Nome;Valor\r\n"A; ""B""\nC";1');
  });
});
