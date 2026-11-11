/** Rótulos e formatações puras da tela de Índices, curvas e calendários. */

import { formatDate } from '@/shared/utils/format';

export type ReferenceView = 'indices' | 'curvas' | 'calendarios' | 'convencoes';
export const REFERENCE_VIEWS: ReferenceView[] = ['indices', 'curvas', 'calendarios', 'convencoes'];

export const SERIES_TYPE_LABELS: Record<string, string> = {
  taxa_diaria: 'Taxa diária',
  inflacao_mensal: 'Inflação mensal',
  indice_nivel: 'Índice em nível',
};

export const SERIES_CATEGORY_LABELS: Record<string, string> = {
  juros: 'Juros',
  inflacao: 'Inflação',
  cambio: 'Câmbio',
  imobiliario: 'Imobiliário',
};

export const PLACE_LABELS: Record<string, string> = {
  nacional: 'Nacional',
  b3: 'B3',
  sao_paulo: 'São Paulo',
};

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Rótulo do vocabulário; o que não está no mapa volta como veio. */
export const labelOf = (labels: Record<string, string>, id: string) => labels[id] ?? id;

/** O ano da URL: só inteiro de quatro dígitos entre 1990 e 2200; o resto vira o ano padrão. */
export function parseYear(raw: string | null, fallback: number): number {
  if (!raw || !/^\d{4}$/.test(raw)) return fallback;
  const year = Number(raw);
  return year >= 1990 && year <= 2200 ? year : fallback;
}

/** Dia da semana de uma data ISO, sem passar por fuso horário. */
export function weekdayName(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return '';
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return WEEKDAYS[day.getUTCDay()];
}

/** "BCB SGS nº 12" quando a série tem número; senão, só a fonte. */
export function sourceLabel(source: string, sgsNumber: number | null): string {
  return sgsNumber === null ? source : `${source} nº ${sgsNumber}`;
}

/** Índice mensal é do mês ("11/2026"); o resto é do dia. */
export function pointDate(type: string, isoDate: string): string {
  return type === 'inflacao_mensal'
    ? isoDate.slice(0, 7).split('-').reverse().join('/')
    : formatDate(isoDate);
}

/** A origem de um feriado, para a tabela. */
export function holidayOrigin(
  origin: 'anbima' | 'lancado',
  by: string | null,
  at: string | null
): string {
  if (origin === 'anbima') return 'ANBIMA (calculado)';
  const day = at ? formatDate(at.slice(0, 10)).slice(0, 5) : null;
  return `Lançado por ${by ?? 'alguém'}${day ? ` em ${day}` : ''}`;
}

/** Data e hora em Brasília, para "última coleta". */
export function instant(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
