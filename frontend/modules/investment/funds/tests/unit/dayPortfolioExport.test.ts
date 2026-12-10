import { describe, expect, it } from 'vitest';

import { buildWorkbook } from '@/shared/lib/exportXlsx';

import type { DayPortfolio } from '../../schemas/funds.schemas';
import { dayPortfolioSheets } from '../../utils/dayPortfolioExport';

const data: DayPortfolio = {
  carteira: {
    id: 'p1',
    data: '2026-09-25',
    fonte: 'xml_anbima',
    pl: 6_832_945.65,
    cota: 1172.32,
    cotas: 5828.54,
    total_ativos: 7_000_000,
    a_receber: 0,
    a_pagar: 167_054.35,
    concilia: true,
  },
  identidade: {
    ativos: 7_000_000,
    a_receber: 0,
    a_pagar: 167_054.35,
    pl: 6_832_945.65,
    diferenca: 0,
    fecha: true,
  },
  anterior: { id: 'p0', data: '2026-09-24' },
  variacao_pl_pct: -0.5,
  linhas: [
    {
      ordem: 1,
      bloco: 'titprivado',
      classe_ativo: { id: 'credito', nome: 'Crédito privado' },
      descricao: 'CRI 24G02236654',
      codigo: '24G02236654',
      isin: 'BRXXXXCRI000',
      emissor_cnpj: '12345678000199',
      indexador: 'IAP',
      taxa: 80.86,
      vencimento: '2030-06-15',
      quantidade: 100,
      pu: 1000,
      valor: 100_000,
      pct_pl: 1.46,
      pdd_pct: 2.5,
      pdd_valor: 2500,
      operacao: null,
      instrumento_id: null,
    },
  ],
  provisoes: [
    {
      codigo: '999',
      apelido: 'Taxa de gestão',
      sentido: 'D',
      data: '2026-10-01',
      valor: 167_054.35,
    },
  ],
};

describe('carteira do dia em Excel', () => {
  it('duas abas, com o contexto em cima e o nome de arquivo sem acento', async () => {
    const { name, sheets } = dayPortfolioSheets(data, {
      fundName: 'FIDC HIGH BRAVE',
      className: 'Classe única',
    });
    expect(name).toBe('carteira-FIDC-HIGH-BRAVE-Classe-unica-2026-09-25.xlsx');
    const wb = await buildWorkbook(sheets);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Ativos', 'Provisões']);
    const ws = wb.getWorksheet('Ativos')!;
    expect(ws.getRow(1).getCell(2).value).toBe('FIDC HIGH BRAVE');
    expect(ws.getRow(6).getCell(2).value).toBe(6_832_945.65);
  });

  it('o valor e a taxa vão como número; a provisão leva a identificação do código', async () => {
    const wb = await buildWorkbook(
      dayPortfolioSheets(data, { fundName: 'F', className: 'C' }).sheets
    );
    const assets = wb.getWorksheet('Ativos')!;
    const row = assets.getRow(9);
    expect(row.getCell(1).value).toBe('CRI 24G02236654');
    expect(row.getCell(4).value).toBe('Crédito privado');
    expect(row.getCell(9).value).toBe(100_000);
    expect(row.getCell(12).value).toBe(80.86);
    const provisions = wb.getWorksheet('Provisões')!;
    expect(provisions.getRow(9).getCell(1).value).toBe('999');
    expect(provisions.getRow(9).getCell(2).value).toBe('Taxa de gestão');
    expect(provisions.getRow(9).getCell(5).value).toBe(167_054.35);
  });
});
