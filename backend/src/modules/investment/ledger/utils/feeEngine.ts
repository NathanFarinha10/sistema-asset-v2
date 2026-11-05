/**
 * Taxas de administração e gestão apropriadas dia a dia (pacote livro-e-cota-gerencial,
 * regras 1 a 4; portado de `taxas-fundo.ts` do sistema anterior com os testes).
 *
 * A taxa anual incide sobre o PL do dia ANTERIOR, pro rata die, linear, e se acumula na
 * competência. A base é explícita (252, 360 ou 365). No sistema anterior era só conferência
 * mostrada na tela; no livro, cada dia vira provisão lançada.
 */

export const FEE_METHOD_VERSION = '1.0.0';

export type DayCountBase = 252 | 360 | 365;

export interface DayNetAssets {
  date: string;
  netAssets: number;
}

export interface FeeConfig {
  /** % ao ano, como no cadastro da classe. Nulo = não cadastrada (não cobra). */
  administrationPct: number | null;
  managementPct: number | null;
  base: DayCountBase;
}

export interface DayFee {
  date: string;
  /** PL sobre o qual a taxa do dia incidiu: o do último dia antes deste. */
  baseNetAssets: number;
  baseDate: string;
  administration: number;
  management: number;
  total: number;
  administrationAccrued: number;
  managementAccrued: number;
  totalAccrued: number;
}

export interface MonthFees {
  month: string;
  days: DayFee[];
  administrationTotal: number;
  managementTotal: number;
  total: number;
  /** Média dos PLs que serviram de base: o denominador do custo efetivo. */
  averageNetAssets: number;
  /** Custo do mês sobre o PL médio, anualizado na mesma base (comparável ao regulamento). */
  effectiveAnnualPct: number;
  /** Dias da competência sem PL anterior: reportados, nunca pulados em silêncio. */
  daysWithoutBase: string[];
  methodVersion: string;
}

/**
 * Apropriação de um dia: PL anterior × taxa anual ÷ base. Linear, não exponencial: é como
 * administrador e auditoria calculam, e `(1+i)^(1/base)` daria centavos que não conciliam.
 */
export function dailyFee(netAssets: number, annualPct: number | null, base: DayCountBase): number {
  if (!annualPct || netAssets <= 0) return 0;
  return (netAssets * (annualPct / 100)) / base;
}

/**
 * Acumula as taxas da competência (`AAAA-MM`). `days` traz também os PLs anteriores ao mês:
 * o primeiro dia útil se apropria sobre o fechamento do mês passado.
 */
export function monthFees(days: DayNetAssets[], month: string, config: FeeConfig): MonthFees {
  const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const ofMonth = ordered.filter((d) => d.date.slice(0, 7) === month);

  const result: DayFee[] = [];
  const daysWithoutBase: string[] = [];
  let administrationAccrued = 0;
  let managementAccrued = 0;

  for (const day of ofMonth) {
    const previous = [...ordered].reverse().find((d) => d.date < day.date);
    if (!previous) {
      daysWithoutBase.push(day.date);
      continue;
    }
    const administration = dailyFee(previous.netAssets, config.administrationPct, config.base);
    const management = dailyFee(previous.netAssets, config.managementPct, config.base);
    administrationAccrued += administration;
    managementAccrued += management;
    result.push({
      date: day.date,
      baseNetAssets: previous.netAssets,
      baseDate: previous.date,
      administration,
      management,
      total: administration + management,
      administrationAccrued,
      managementAccrued,
      totalAccrued: administrationAccrued + managementAccrued,
    });
  }

  const averageNetAssets = result.length
    ? result.reduce((s, d) => s + d.baseNetAssets, 0) / result.length
    : 0;
  const total = administrationAccrued + managementAccrued;
  return {
    month,
    days: result,
    administrationTotal: administrationAccrued,
    managementTotal: managementAccrued,
    total,
    averageNetAssets,
    effectiveAnnualPct:
      averageNetAssets > 0 && result.length > 0
        ? (total / averageNetAssets) * (config.base / result.length) * 100
        : 0,
    daysWithoutBase,
    methodVersion: FEE_METHOD_VERSION,
  };
}
