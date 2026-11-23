import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import {
  buildWorkbook,
  fileName,
  sheetName,
  xlsxSheet,
  XLSX_FORMATS,
} from '@/shared/lib/exportXlsx';

// Os casos vêm de `export-xlsx.test.ts` (pacote pagina-fundo), que travava a exportação do
// sistema anterior: dado, não texto.
interface Row {
  descricao: string;
  valor: number;
  vencimento: string | null;
  taxa: number | null;
}

const rows: Row[] = [
  { descricao: 'CRI Florata', valor: 1_234_567.89, vencimento: '2030-06-15', taxa: 11.5 },
  { descricao: 'LFT 2027', valor: -500_000, vencimento: '2027-03-01', taxa: null },
  { descricao: 'Caixa', valor: 42.5, vencimento: null, taxa: null },
];

const sheet = (name = 'Carteira', data = rows) =>
  xlsxSheet<Row>({
    name,
    header: [
      ['Fundo', 'FIDC HIGH'],
      ['Data', '23/07/2026'],
    ],
    columns: [
      { title: 'Descrição', value: (r) => r.descricao },
      { title: 'Valor', value: (r) => r.valor, kind: 'moeda' },
      { title: 'Vencimento', value: (r) => r.vencimento, kind: 'data' },
      { title: 'Taxa', value: (r) => r.taxa, kind: 'percentual' },
    ],
    rows: data,
  });

const find = (ws: ExcelJS.Worksheet, label: string) => {
  let found: ExcelJS.Row | null = null;
  ws.eachRow((row) => {
    if (row.getCell(1).value === label) found = row;
  });
  if (!found) throw new Error(`linha ${label} não encontrada`);
  return found as ExcelJS.Row;
};

describe('exportação para Excel', () => {
  it('número sai como número, com o sinal da posição vendida', async () => {
    const ws = (await buildWorkbook([sheet()])).getWorksheet('Carteira')!;
    expect(find(ws, 'CRI Florata').getCell(2).value).toBe(1_234_567.89);
    expect(find(ws, 'LFT 2027').getCell(2).value).toBe(-500_000);
  });

  it('data sai como data, no dia certo; vazio continua vazio', async () => {
    const ws = (await buildWorkbook([sheet()])).getWorksheet('Carteira')!;
    const d = find(ws, 'CRI Florata').getCell(3).value as Date;
    expect(d).toBeInstanceOf(Date);
    expect(d.toISOString().slice(0, 10)).toBe('2030-06-15');
    expect(find(ws, 'Caixa').getCell(3).value).toBeNull();
    expect(find(ws, 'Caixa').getCell(4).value).toBeNull();
  });

  it('o formato pt-BR fica na célula, e não na string', async () => {
    const ws = (await buildWorkbook([sheet()])).getWorksheet('Carteira')!;
    expect(find(ws, 'CRI Florata').getCell(2).numFmt).toBe(XLSX_FORMATS.moeda);
  });

  it('o contexto vem antes da tabela; os títulos ficam congelados e com filtro', async () => {
    const ws = (await buildWorkbook([sheet()])).getWorksheet('Carteira')!;
    expect(ws.getRow(1).values).toEqual([undefined, 'Fundo', 'FIDC HIGH']);
    expect(ws.getRow(4).getCell(1).value).toBe('Descrição');
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    expect(ws.autoFilter).toMatchObject({ from: { row: 4, column: 1 } });
  });

  it('tabela vazia não quebra nem liga filtro', async () => {
    const ws = (await buildWorkbook([sheet('Carteira', [])])).getWorksheet('Carteira')!;
    expect(ws.autoFilter ?? null).toBeNull();
    expect(ws.getRow(4).getCell(1).value).toBe('Descrição');
  });

  it('várias abas; o arquivo relido tem os mesmos números', async () => {
    const wb = await buildWorkbook([sheet(), sheet('Provisões')]);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Carteira', 'Provisões']);
    const reread = new ExcelJS.Workbook();
    await reread.xlsx.load(await wb.xlsx.writeBuffer());
    expect(find(reread.getWorksheet('Carteira')!, 'CRI Florata').getCell(2).value).toBe(
      1_234_567.89
    );
  });
});

describe('nomes', () => {
  it('aba: até 31 caracteres e sem caractere proibido', () => {
    const name = sheetName('Risco: limites/2026 [oficial] com nome muito comprido');
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[:\\/?*[\]]/);
  });

  it('arquivo: sem acento, sem parte vazia, nunca sem nome', () => {
    expect(fileName('Carteira', 'FUNDO AÇÃO/2026')).toBe('Carteira-FUNDO-ACAO-2026.xlsx');
    expect(fileName('posicoes', null, '2026-08-11')).toBe('posicoes-2026-08-11.xlsx');
    expect(fileName('///')).toBe('export.xlsx');
  });
});
