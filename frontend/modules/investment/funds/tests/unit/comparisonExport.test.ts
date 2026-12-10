import { describe, expect, it } from 'vitest';

import { buildWorkbook } from '@/shared/lib/exportXlsx';

import type { ComparisonRow } from '../../schemas/funds.schemas';
import { comparisonSheets } from '../../utils/comparisonExport';

const side = (valor: number, pu: number | null, quantidade: number | null) => ({
  lotes: 1,
  quantidade,
  pu,
  valor,
});

const row: ComparisonRow = {
  chave: 'i:1',
  descricao: 'BEYOND',
  instrumento_id: 'i1',
  categoria: 'alterado',
  mudancas: ['quantidade', 'preco', 'valor'],
  hoje: side(59_435.37, 1.0191, 58_326.32),
  anterior: side(228_325.69, 1.0185, 224_173.31),
  variacao_valor: -168_890.32,
  variacao_valor_pct: -73.97,
  variacao_pu: 0.0005,
  variacao_pu_pct: 0.05,
  variacao_quantidade: -165_846.99,
  valor_da_variacao_quantidade: -169_000.5,
};

const data = {
  carteira: { data: '2026-09-24' },
  anterior: { data: '2026-09-23' },
  totais: { hoje: 16_727_595.54, anterior: 16_887_710.48, variacao: -160_114.94 },
};

describe('comparação diária em Excel', () => {
  it('uma aba, com o contexto em cima e o nome de arquivo sem acento', async () => {
    const { name, sheets } = comparisonSheets(data, [row], {
      fundName: 'B2C WAREHOUSE FIM',
      className: 'Classe única',
      viewLabel: 'Todas as Alterações',
    });
    expect(name).toBe('comparacao-B2C-WAREHOUSE-FIM-Classe-unica-2026-09-24.xlsx');
    const wb = await buildWorkbook(sheets);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Comparação']);
    const ws = wb.getWorksheet('Comparação')!;
    expect(ws.getRow(1).getCell(2).value).toBe('B2C WAREHOUSE FIM');
    expect(ws.getRow(5).getCell(2).value).toBe('Todas as Alterações');
    expect(ws.getRow(6).getCell(2).value).toBe(-160_114.94);
  });

  it('valores e percentuais vão como número; o que mudou vai em texto', async () => {
    const { sheets } = comparisonSheets(data, [row], {
      fundName: 'F',
      className: 'C',
      viewLabel: 'Todos',
    });
    const ws = (await buildWorkbook(sheets)).getWorksheet('Comparação')!;
    const line = ws.getRow(9);
    expect(line.getCell(1).value).toBe('BEYOND');
    expect(line.getCell(3).value).toBe('Quantidade, Preço, Valor');
    expect(line.getCell(14).value).toBe(-168_890.32);
    expect(line.getCell(15).value).toBe(-73.97);
  });
});
