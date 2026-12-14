/**
 * Número digitado, no costume brasileiro: vírgula decimal e ponto de milhar (`1.234,56`). Sem
 * vírgula, pontos que separam grupos de três dígitos (`1.000`, `12.345.678`) são milhar; um ponto
 * só com outro número de casas (`8.05`) é decimal. Vazio ou inválido vira `NaN`.
 */
export function parseDecimalInput(text: string): number {
  const clean = text.trim().replace(/\s/g, '');
  if (!clean) return Number.NaN;
  const thousandsOnly = /^-?\d{1,3}(\.\d{3})+$/.test(clean);
  const normalized =
    clean.includes(',') || thousandsOnly ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

/** D+n em dias úteis, sem feriados (sugestão; o backoffice confirma pela nota). */
export function addWeekdays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  let added = 0;
  while (added < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  return date.toISOString().slice(0, 10);
}

export const BOLETA_KINDS = [
  { id: 'compra', label: 'Compra' },
  { id: 'venda', label: 'Venda' },
] as const;

export const DOCUMENT_KINDS = [
  { id: 'nota_de_corretagem', label: 'Nota de corretagem' },
  { id: 'boletim_de_subscricao', label: 'Boletim de subscrição' },
  { id: 'extrato', label: 'Extrato' },
  { id: 'ordem', label: 'Ordem' },
  { id: 'outro', label: 'Outro' },
] as const;
