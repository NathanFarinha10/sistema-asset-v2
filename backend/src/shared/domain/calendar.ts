/**
 * Calendário de dias úteis (decisão do usuário, pacote filas-de-atividades): os feriados
 * nacionais do calendário ANBIMA, no fuso de Brasília. Prazos e SLAs contam dias úteis; o
 * sistema anterior contava dias corridos e comparava a data UTC (a atividade que vencia hoje
 * aparecia atrasada depois das 21h).
 *
 * Os feriados móveis saem da Páscoa (algoritmo de Meeus/Jones/Butcher):
 * - Carnaval: segunda e terça, 48 e 47 dias antes;
 * - Sexta-feira Santa: 2 dias antes;
 * - Corpus Christi: 60 dias depois.
 *
 * O Dia da Consciência Negra (20/11) é feriado nacional desde 2024 (Lei 14.759/2023).
 * Datas em `AAAA-MM-DD`.
 */

const FIXED_HOLIDAYS: [string, string][] = [
  ['01-01', 'Confraternização Universal'],
  ['04-21', 'Tiradentes'],
  ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'],
  ['12-25', 'Natal'],
];

export interface Holiday {
  date: string;
  name: string;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const toIso = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const fromIso = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const addDays = (iso: string, days: number): string =>
  toIso(new Date(fromIso(iso).getTime() + days * 86_400_000));

/** Domingo de Páscoa do ano (calendário gregoriano). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Os feriados nacionais (ANBIMA) de um ano, com o nome, em ordem de data. */
export function nationalHolidayList(year: number): Holiday[] {
  const easter = easterSunday(year);
  const list: Holiday[] = [
    ...FIXED_HOLIDAYS.map(([md, name]) => ({ date: `${year}-${md}`, name })),
    ...(year >= 2024 ? [{ date: `${year}-11-20`, name: 'Consciência Negra' }] : []),
    { date: addDays(easter, -48), name: 'Carnaval (segunda-feira)' },
    { date: addDays(easter, -47), name: 'Carnaval (terça-feira)' },
    { date: addDays(easter, -2), name: 'Sexta-feira Santa' },
    { date: addDays(easter, 60), name: 'Corpus Christi' },
  ];
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

const cache = new Map<number, ReadonlySet<string>>();

/** Os feriados nacionais (ANBIMA) de um ano. */
export function nationalHolidays(year: number): ReadonlySet<string> {
  const cached = cache.get(year);
  if (cached) return cached;
  const holidays = new Set(nationalHolidayList(year).map((h) => h.date));
  cache.set(year, holidays);
  return holidays;
}

/**
 * Os feriados lançados à mão na praça nacional (Cadastro › Índices, curvas e calendários;
 * decisão do usuário de 11/11/2026). O domínio continua puro: quem lê o banco é
 * `shared/database/calendarHolidays`, na subida do servidor e a cada lançamento.
 */
let extraHolidays: ReadonlySet<string> = new Set();

export function setExtraHolidays(dates: Iterable<string>): void {
  extraHolidays = new Set(dates);
}

export function isBusinessDay(iso: string): boolean {
  const weekday = fromIso(iso).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  if (extraHolidays.has(iso)) return false;
  return !nationalHolidays(Number(iso.slice(0, 4))).has(iso);
}

/** `days` dias úteis depois de `iso` (0 = o próprio dia, ou o próximo útil se não for). */
export function addBusinessDays(iso: string, days: number): string {
  let current = iso;
  while (!isBusinessDay(current)) current = addDays(current, 1);
  for (let counted = 0; counted < days;) {
    current = addDays(current, 1);
    if (isBusinessDay(current)) counted += 1;
  }
  return current;
}

/** `days` dias úteis antes de `iso` (0 = o próprio dia, ou o útil anterior se não for). */
export function subtractBusinessDays(iso: string, days: number): string {
  let current = iso;
  while (!isBusinessDay(current)) current = addDays(current, -1);
  for (let counted = 0; counted < days;) {
    current = addDays(current, -1);
    if (isBusinessDay(current)) counted += 1;
  }
  return current;
}

/** Dias úteis de `from` (exclusive) até `to` (inclusive); zero quando `to` não é depois. */
export function businessDaysBetween(from: string, to: string): number {
  let count = 0;
  for (let current = addDays(from, 1); current <= to; current = addDays(current, 1)) {
    if (isBusinessDay(current)) count += 1;
  }
  return count;
}

/** O dia do calendário em Brasília para um instante. */
export function dayInSaoPaulo(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(instant);
}

/** Atrasada: o prazo é anterior ao dia de hoje em Brasília (vira à meia-noite de Brasília). */
export function isOverdue(dueDate: string | null, now: Date): boolean {
  return dueDate !== null && dueDate < dayInSaoPaulo(now);
}

/**
 * As datas de uma série mensal entre `from` e `to`: o último dia de cada mês, e `to` no mês
 * corrente (a série termina na data pedida, não num fim de mês que ainda não chegou). Com mais
 * de `max` datas, ficam as mais recentes.
 */
export function monthEndDates(from: string, to: string, max = 36): string[] {
  if (from > to) return [];
  const dates: string[] = [];
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  for (;;) {
    const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    if (lastDay >= to) {
      dates.push(to);
      break;
    }
    dates.push(lastDay);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return dates.slice(-max);
}
