/**
 * Taxas de administração e gestão apropriadas dia a dia (pacote livro-e-cota-gerencial,
 * regras 1 a 4; portado de `taxas-fundo.ts` do sistema anterior com os testes).
 *
 * A taxa anual incide sobre o PL do dia ANTERIOR, pro rata die, linear, e se acumula na
 * competência. A base é explícita (252, 360 ou 365). No sistema anterior era só conferência
 * mostrada na tela; no livro, cada dia vira provisão lançada.
 *
 * A base decide o que conta como dia:
 * - 252: cada dia com PL (dia útil) apropria um dia.
 * - 360 e 365: cada dia CORRIDO da competência apropria sobre o último PL anterior a ele.
 *   O dia sem PL (fim de semana, feriado) é lançado no primeiro dia com PL seguinte, de
 *   modo que a segunda-feira leva sábado, domingo e ela mesma. O fim de semana que fecha o
 *   mês fica no último dia com PL do mês, para não vazar de competência.
 *
 * O fim da competência só entra se o mês tem PL até perto dele (no máximo `MAX_CLOSING_GAP_DAYS`
 * dias corridos depois do último PL: fim de semana e feriado). Mês com a carteira cortada no
 * meio (a série acaba no dia 3, por exemplo) não apropria os dias que não têm PL: antes, todos
 * eles caíam no último dia com PL e o valor "estourava" nas bases 360 e 365.
 *
 * 1.1.0: dias corridos nas bases 360 e 365 (antes, só dias úteis em qualquer base).
 * 1.1.1: o fim do mês sem PL não é apropriado no último dia com PL.
 */

export const FEE_METHOD_VERSION = '1.1.1';

/** O maior intervalo sem PL no fim do mês que ainda é fim de semana ou feriado. */
const MAX_CLOSING_GAP_DAYS = 4;

export type DayCountBase = 252 | 360 | 365;

export interface DayNetAssets {
  date: string;
  netAssets: number;
}

export interface FeeConfig {
  /** % ao ano, como no cadastro da subclasse. Nulo = não cadastrada (não cobra). */
  administrationPct: number | null;
  managementPct: number | null;
  base: DayCountBase;
}

export interface DayFee {
  date: string;
  /** PL sobre o qual a taxa do dia incidiu: o do último dia antes deste. */
  baseNetAssets: number;
  baseDate: string;
  /** Dias apropriados neste lançamento: 1 em dias úteis; 3 numa segunda em dias corridos. */
  accrualDays: number;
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
  /** Média dos PLs que serviram de base, ponderada pelos dias: o denominador do custo efetivo. */
  averageNetAssets: number;
  /** Dias apropriados na competência (úteis na base 252; corridos nas bases 360 e 365). */
  accrualDays: number;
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
  const lastBefore = (date: string) => [...ordered].reverse().find((d) => d.date < date);

  // Cada lançamento do mês junta os dias que apropria, todos sobre o mesmo PL de base.
  const bookings = new Map<string, string[]>(ofMonth.map((d) => [d.date, []]));
  if (config.base === 252) {
    for (const day of ofMonth) bookings.get(day.date)?.push(day.date);
  } else if (ofMonth.length > 0) {
    const last = ofMonth[ofMonth.length - 1].date;
    const monthDays = calendarDaysOf(month);
    const closingGap = monthDays.length - Number(last.slice(8, 10));
    for (const calendarDay of monthDays) {
      const bookedAt = ofMonth.find((d) => d.date >= calendarDay)?.date;
      if (bookedAt) bookings.get(bookedAt)?.push(calendarDay);
      else if (closingGap <= MAX_CLOSING_GAP_DAYS) bookings.get(last)?.push(calendarDay);
    }
  }

  const result: DayFee[] = [];
  const daysWithoutBase: string[] = [];
  let administrationAccrued = 0;
  let managementAccrued = 0;
  let weightedNetAssets = 0;
  let accrualDays = 0;

  for (const day of ofMonth) {
    let administration = 0;
    let management = 0;
    let firstBase: DayNetAssets | undefined;
    let counted = 0;
    for (const accrued of bookings.get(day.date) ?? []) {
      const base = lastBefore(accrued);
      if (!base) {
        daysWithoutBase.push(accrued);
        continue;
      }
      firstBase ??= base;
      counted += 1;
      weightedNetAssets += base.netAssets;
      administration += dailyFee(base.netAssets, config.administrationPct, config.base);
      management += dailyFee(base.netAssets, config.managementPct, config.base);
    }
    if (!firstBase) continue;
    accrualDays += counted;
    administrationAccrued += administration;
    managementAccrued += management;
    result.push({
      date: day.date,
      baseNetAssets: firstBase.netAssets,
      baseDate: firstBase.date,
      accrualDays: counted,
      administration,
      management,
      total: administration + management,
      administrationAccrued,
      managementAccrued,
      totalAccrued: administrationAccrued + managementAccrued,
    });
  }

  const averageNetAssets = accrualDays > 0 ? weightedNetAssets / accrualDays : 0;
  const total = administrationAccrued + managementAccrued;
  return {
    month,
    days: result,
    administrationTotal: administrationAccrued,
    managementTotal: managementAccrued,
    total,
    averageNetAssets,
    accrualDays,
    effectiveAnnualPct:
      averageNetAssets > 0 && accrualDays > 0
        ? (total / averageNetAssets) * (config.base / accrualDays) * 100
        : 0,
    daysWithoutBase,
    methodVersion: FEE_METHOD_VERSION,
  };
}

/** Os dias corridos da competência `AAAA-MM`, em ISO. */
function calendarDaysOf(month: string): string[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
