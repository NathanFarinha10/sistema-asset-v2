/** Dias corridos de `from` até `to` (AAAA-MM-DD); negativo se `to` é anterior. */
export function daysUntil(from: string, to: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** "hoje", "amanhã", "em 5 dias" ou "há 2 dias". */
export function daysLabel(days: number): string {
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days === -1) return 'ontem';
  if (days > 1) return `em ${days} dias`;
  return `há ${Math.abs(days)} dias`;
}

/** Agrupa por `data`, em ordem crescente, mantendo a ordem de chegada dentro do dia. */
export function groupByDate<T extends { data: string }>(
  items: T[]
): { date: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(item.data);
    if (list) list.push(item);
    else groups.set(item.data, [item]);
  }
  return [...groups]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, list]) => ({ date, items: list }));
}
