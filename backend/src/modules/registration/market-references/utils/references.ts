import { nationalHolidayList } from '@shared/domain/calendar';

import { SERIES_KINDS, type SeriesKind } from './catalog';
import type { Quote } from './indices';

/**
 * Cadastro › Índices, curvas e calendários (decisões do usuário de 11/11/2026): a série nova
 * vem do SGS do BCB, o ponto se corrige com aprovação e sem reescrever o que a fonte publicou,
 * e o feriado lançado na praça nacional entra na contagem de dias úteis. Funções puras.
 */

export const SERIES_CATEGORIES = ['juros', 'inflacao', 'cambio', 'imobiliario'] as const;
export type SeriesCategoryId = (typeof SERIES_CATEGORIES)[number];

export const CALENDARS = [
  {
    id: 'nacional',
    name: 'Nacional (ANBIMA)',
    use: 'Conta os dias úteis de prazos, SLAs, da Agenda e da coleta da curva.',
    counts: true,
  },
  {
    id: 'b3',
    name: 'B3 (pregão)',
    use: 'Só registro: nenhum cálculo usa esta praça ainda.',
    counts: false,
  },
  {
    id: 'sao_paulo',
    name: 'São Paulo (municipal)',
    use: 'Só registro: nenhum cálculo usa esta praça ainda.',
    counts: false,
  },
] as const;
export type CalendarId = (typeof CALENDARS)[number]['id'];
export const CALENDAR_IDS = CALENDARS.map((c) => c.id) as [CalendarId, ...CalendarId[]];

/** As convenções de contagem de prazo e de capitalização que a plataforma conhece. */
export const DAY_COUNTS = [
  {
    id: 'du_252',
    name: 'Dias úteis / 252',
    rule: 'Juros compostos pelos dias úteis do calendário nacional, com o ano de 252 dias úteis.',
    usedIn: 'Taxa diária anualizada do CDI e da Selic; vértices da curva (ETTJ da ANBIMA).',
    inUse: true,
  },
  {
    id: 'dias_uteis',
    name: 'Prazo em dias úteis',
    rule: 'O prazo anda só em dia útil do calendário nacional; o dia do pedido não conta.',
    usedIn: 'Prazos e SLAs das filas, antecedência da Agenda e prazos de cotização dos fundos.',
    inUse: true,
  },
  {
    id: 'dias_corridos',
    name: 'Prazo em dias corridos',
    rule: 'O prazo conta todos os dias do calendário.',
    usedIn: 'Prazos de cotização e liquidação dos fundos que a ficha registra em dias corridos.',
    inUse: true,
  },
  {
    id: 'dc_360',
    name: 'Dias corridos / 360',
    rule: 'Juros pelos dias corridos, com o ano de 360 dias.',
    usedIn: 'Nenhum cálculo usa ainda.',
    inUse: false,
  },
  {
    id: 'dc_365',
    name: 'Dias corridos / 365',
    rule: 'Juros pelos dias corridos, com o ano de 365 dias.',
    usedIn: 'Nenhum cálculo usa ainda.',
    inUse: false,
  },
  {
    id: '30_360',
    name: '30 / 360',
    rule: 'Todo mês conta 30 dias, e o ano, 360.',
    usedIn: 'Nenhum cálculo usa ainda.',
    inUse: false,
  },
] as const;

export interface Correction {
  date: string;
  value: number;
  /** Instante em que a correção passou a valer (ISO). */
  appliedAt: string;
}

/** Os pontos como valem: o da fonte, ou a correção mais recente da data. Em ordem de data. */
export function applyCorrections(quotes: Quote[], corrections: Correction[]): Quote[] {
  const byDate = new Map(quotes.map((q) => [q.date, q.value]));
  const ordered = [...corrections].sort((a, b) => a.appliedAt.localeCompare(b.appliedAt));
  for (const c of ordered) byDate.set(c.date, c.value);
  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type Check = { ok: true } | { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Check => ({ ok: false, code, message });

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** O pedido de correção de um ponto faz sentido para a série? */
export function checkCorrection(input: {
  kind: SeriesKind;
  date: string;
  value: number;
  /** O valor que vale hoje na data; nulo se a série não tem o ponto. */
  current: number | null;
  today: string;
}): Check {
  if (input.date > input.today) {
    return refuse('DATA_FUTURA', 'Não se corrige um ponto de data futura.');
  }
  if (input.kind === 'inflacao_mensal' && !input.date.endsWith('-01')) {
    return refuse(
      'DATA_FORA_DO_PADRAO',
      'O índice mensal é carimbado no dia 1º do mês de referência: use o dia 1º.',
    );
  }
  if (input.kind !== 'inflacao_mensal' && [0, 6].includes(weekday(input.date))) {
    return refuse('DATA_FORA_DO_PADRAO', 'A série diária não tem ponto em fim de semana.');
  }
  if (!Number.isFinite(input.value)) return refuse('VALOR_INVALIDO', 'Informe um número.');
  if (input.current !== null && input.current === input.value) {
    return refuse('SEM_MUDANCA', 'O ponto já tem esse valor.');
  }
  return { ok: true };
}

/** A série nova não repete código nem número do SGS de uma série que já existe. */
export function checkNewSeries(
  input: { code: string; kind: string; providerCode: string },
  existing: { code: string; providerCode: string; source: string }[],
): Check {
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(input.code)) {
    return refuse(
      'CODIGO_INVALIDO',
      'O código tem de 2 a 20 caracteres: letras maiúsculas, números e "_", começando por letra.',
    );
  }
  if (!(SERIES_KINDS as readonly string[]).includes(input.kind)) {
    return refuse('TIPO_INVALIDO', 'Tipo de série inválido.');
  }
  if (!/^\d{1,6}$/.test(input.providerCode)) {
    return refuse('NUMERO_SGS_INVALIDO', 'O número da série no SGS tem só dígitos.');
  }
  if (existing.some((s) => s.code === input.code)) {
    return refuse('SERIE_JA_EXISTE', 'Já existe uma série com este código.');
  }
  const twin = existing.find((s) => s.source === 'bcb' && s.providerCode === input.providerCode);
  if (twin) {
    return refuse(
      'SERIE_JA_EXISTE',
      `A série ${twin.code} já traz o número ${input.providerCode} do SGS.`,
    );
  }
  return { ok: true };
}

export interface LaunchedHoliday {
  id: string;
  calendar: string;
  date: string;
  name: string;
}

export interface CalendarRow {
  date: string;
  name: string;
  calendar: string;
  /** `anbima` (calculado no código) ou `lancado` (à mão). */
  origin: 'anbima' | 'lancado';
  id: string | null;
  /** Cai em sábado ou domingo: não tira dia útil. */
  weekend: boolean;
}

/** O calendário de um ano: os feriados nacionais calculados e os lançados, e os dias úteis. */
export function calendarYear(year: number, launched: LaunchedHoliday[]) {
  const rows: CalendarRow[] = [
    ...nationalHolidayList(year).map((h) => ({
      date: h.date,
      name: h.name,
      calendar: 'nacional',
      origin: 'anbima' as const,
      id: null,
      weekend: [0, 6].includes(weekday(h.date)),
    })),
    ...launched
      .filter((h) => h.date.startsWith(`${year}-`))
      .map((h) => ({
        date: h.date,
        name: h.name,
        calendar: h.calendar,
        origin: 'lancado' as const,
        id: h.id,
        weekend: [0, 6].includes(weekday(h.date)),
      })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.calendar.localeCompare(b.calendar));

  const off = new Set(rows.filter((r) => r.calendar === 'nacional').map((r) => r.date));
  let businessDays = 0;
  const day = new Date(Date.UTC(year, 0, 1));
  while (day.getUTCFullYear() === year) {
    const iso = day.toISOString().slice(0, 10);
    if (![0, 6].includes(day.getUTCDay()) && !off.has(iso)) businessDays += 1;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return { year, rows, businessDays };
}

/** Lançar o feriado faz sentido? Não repete o calculado nem outro lançado na mesma praça. */
export function checkHoliday(
  input: { calendar: string; date: string },
  launched: LaunchedHoliday[],
): Check {
  const year = Number(input.date.slice(0, 4));
  if (
    input.calendar === 'nacional' &&
    nationalHolidayList(year).some((h) => h.date === input.date)
  ) {
    return refuse('FERIADO_JA_EXISTE', 'Essa data já é feriado nacional no calendário ANBIMA.');
  }
  if (launched.some((h) => h.calendar === input.calendar && h.date === input.date)) {
    return refuse('FERIADO_JA_EXISTE', 'Já há um feriado lançado nessa data, nessa praça.');
  }
  return { ok: true };
}
