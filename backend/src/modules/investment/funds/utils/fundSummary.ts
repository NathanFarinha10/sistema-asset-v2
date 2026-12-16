/**
 * O resumo do fundo a partir das carteiras das subclasses (função pura). O PL do fundo é a soma
 * dos PLs das subclasses **só quando todas estão no mesmo dia**: somar subclasses de dias
 * diferentes daria um número que nunca existiu. Nesse caso o PL fica nulo e o motivo vai junto.
 */

export interface ClassPosition {
  positionId: string;
  date: string;
  source: string;
  reconstruction: boolean;
  netAssets: number;
  quotaValue: number;
  quotaCount: number;
  reconciled: boolean;
}

export type FundTotalGap = 'sem_carteira' | 'classe_sem_carteira' | 'datas_diferentes';

export interface FundTotal {
  netAssets: number | null;
  date: string | null;
  gap: FundTotalGap | null;
}

export function fundTotal(latest: (ClassPosition | null)[]): FundTotal {
  const present = latest.filter((p): p is ClassPosition => p !== null);
  if (present.length === 0) return { netAssets: null, date: null, gap: 'sem_carteira' };
  if (present.length < latest.length) {
    return { netAssets: null, date: null, gap: 'classe_sem_carteira' };
  }
  const dates = new Set(present.map((p) => p.date));
  if (dates.size > 1) return { netAssets: null, date: null, gap: 'datas_diferentes' };
  return {
    netAssets: present.reduce((total, p) => total + p.netAssets, 0),
    date: present[0].date,
    gap: null,
  };
}

/** Dias corridos entre a carteira e o dia de referência (0 = do próprio dia). */
export function daysBehind(positionDate: string, referenceDate: string): number {
  return Math.round(
    (Date.parse(`${referenceDate}T00:00:00Z`) - Date.parse(`${positionDate}T00:00:00Z`)) /
      86_400_000,
  );
}
