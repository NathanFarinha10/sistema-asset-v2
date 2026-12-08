/**
 * Exportação em CSV (planilha simples, sem formatação). Pura, para a tela e o teste: `toCsv`
 * monta o texto e `downloadCsv` o entrega ao navegador. Ponto e vírgula como separador e BOM no
 * início, para o Excel em português abrir com acentos e colunas certos.
 */

export interface CsvColumn<T> {
  title: string;
  /** O valor cru da linha, sem formatar; números saem com vírgula decimal. */
  value: (row: T) => string | number | null | undefined;
}

const SEPARATOR = ';';

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'number' ? String(value).replace('.', ',') : value;
  // Aspas, separador e quebra de linha pedem a célula entre aspas, com as aspas dobradas.
  return /["\n\r;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const header = columns.map((c) => cell(c.title)).join(SEPARATOR);
  const lines = rows.map((row) => columns.map((c) => cell(c.value(row))).join(SEPARATOR));
  return [header, ...lines].join('\r\n');
}

export function downloadCsv(name: string, content: string): void {
  const blob = new Blob([`﻿${content}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.endsWith('.csv') ? name : `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
