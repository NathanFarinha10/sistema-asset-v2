/**
 * Aritmética de meses (`AAAA-MM`) dos motores do Real Estate Equity. A projeção, a curva de obra
 * e o DCF contam em meses: o dia não entra em nenhuma conta.
 */

/** O mês (`AAAA-MM`) de uma data (`AAAA-MM-DD`) ou de um mês já truncado. */
export const monthOf = (value: string): string => value.slice(0, 7);

const parts = (month: string): [number, number] => {
  const [year, number] = monthOf(month).split('-').map(Number);
  return [year, number];
};

/** Quantos meses `month` está depois de `base` (negativo se antes). */
export function monthIndex(month: string, base: string): number {
  const [y, m] = parts(month);
  const [y0, m0] = parts(base);
  return (y - y0) * 12 + (m - m0);
}

/** Meses entre dois `AAAA-MM`; nulo quando falta uma das pontas. */
export function monthsBetween(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  return monthIndex(to, from);
}

/** O mês `count` meses depois de `base` (`AAAA-MM`). */
export function addMonths(base: string, count: number): string {
  const [year, month] = parts(base);
  const total = year * 12 + (month - 1) + count;
  const y = Math.floor(total / 12);
  return `${y}-${String((total % 12) + 1).padStart(2, '0')}`;
}
