import type { Workbook, Worksheet } from 'exceljs';

/**
 * Exportação para Excel (pacote pagina-fundo, regra 11): **exportar dado, não texto**. Número vai
 * como número e data como data, com o formato pt-BR na célula; cabeçalho de contexto acima da
 * tabela; a linha de títulos congelada e com filtro. Roda no navegador, com o que já está na
 * tela; a biblioteca (`exceljs`) só carrega quando a pessoa exporta. Está em `shared/` porque
 * toda lista exportável usa a mesma regra.
 */

/** Formatos numéricos do Excel (o separador segue o idioma de quem abre). */
export const XLSX_FORMATS = {
  moeda: '"R$" #,##0.00;[Red]-"R$" #,##0.00',
  numero: '#,##0.00',
  inteiro: '#,##0',
  quantidade: '#,##0.00000000',
  percentual: '0.00"%"',
  data: 'dd/mm/yyyy',
} as const;

export type ColumnKind = 'texto' | keyof typeof XLSX_FORMATS;

export interface XlsxColumn<T> {
  title: string;
  /** O valor cru da linha, sem formatar. */
  value: (row: T) => string | number | null | undefined;
  kind?: ColumnKind;
  /** Largura em caracteres; sem ela, estimada pelo título. */
  width?: number;
}

export interface XlsxSheet<T> {
  name: string;
  columns: XlsxColumn<T>[];
  rows: T[];
  /** Linhas de contexto acima da tabela (fundo, data, conciliação). */
  header?: [string, string | number][];
}

/** "2026-08-11" → data ao meio-dia UTC, para o Excel não virar o dia por fuso. */
function dateFromIso(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const d = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Nome de aba válido no Excel: até 31 caracteres, sem : \ / ? * [ ]. */
export function sheetName(name: string): string {
  return name.replace(/[:\\/?*[\]]/g, '-').slice(0, 31) || 'Planilha';
}

/** Nome de arquivo sem acento nem caractere problemático. */
export function fileName(...parts: (string | null | undefined)[]): string {
  const base = parts
    .filter(Boolean)
    .join('-')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'export'}.xlsx`;
}

// A lista de abas mistura tipos de linha diferentes: cada aba é coerente consigo mesma.
type AnySheet = XlsxSheet<never>;

function fillSheet(ws: Worksheet, sheet: AnySheet) {
  for (const [label, value] of sheet.header ?? []) ws.addRow([label, value]);
  if (sheet.header?.length) ws.addRow([]);
  const titleRow = ws.rowCount + 1;
  ws.addRow(sheet.columns.map((c) => c.title)).font = { bold: true };
  for (const row of sheet.rows) {
    ws.addRow(
      sheet.columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined || v === '') return null;
        if (c.kind === 'data') return dateFromIso(v) ?? v;
        return v;
      })
    );
  }
  sheet.columns.forEach((c, i) => {
    const column = ws.getColumn(i + 1);
    column.width = c.width ?? Math.min(42, Math.max(c.title.length + 2, 12));
    const format = c.kind && c.kind !== 'texto' ? XLSX_FORMATS[c.kind] : undefined;
    if (!format) return;
    for (let r = titleRow + 1; r <= ws.rowCount; r += 1) {
      const cell = ws.getRow(r).getCell(i + 1);
      if (cell.value !== null && cell.value !== undefined) cell.numFmt = format;
    }
  });
  // A linha de títulos congelada: rolar 500 posições não perde a referência.
  ws.views = [{ state: 'frozen', ySplit: titleRow }];
  if (sheet.rows.length > 0) {
    ws.autoFilter = {
      from: { row: titleRow, column: 1 },
      to: { row: ws.rowCount, column: sheet.columns.length },
    };
  }
}

/** Monta a pasta de trabalho, sem baixar: é aqui que mora o que pode errar (e o que se testa). */
export async function buildWorkbook(sheets: AnySheet[]): Promise<Workbook> {
  const { Workbook: WorkbookClass } = await import('exceljs');
  const wb = new WorkbookClass();
  for (const sheet of sheets) fillSheet(wb.addWorksheet(sheetName(sheet.name)), sheet);
  return wb;
}

/** Gera o arquivo e entrega para o navegador baixar. */
export async function downloadXlsx(name: string, sheets: AnySheet[]): Promise<void> {
  const wb = await buildWorkbook(sheets);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Uma aba tipada para a lista de abas (a lista aceita abas de linhas diferentes). */
export const xlsxSheet = <T>(sheet: XlsxSheet<T>): AnySheet => sheet as unknown as AnySheet;
