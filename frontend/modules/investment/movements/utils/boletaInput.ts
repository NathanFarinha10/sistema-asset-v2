export { parseDecimalInput } from '@/shared/utils/decimalInput';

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
