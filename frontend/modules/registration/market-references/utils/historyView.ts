import type { LineSeries } from '@/shared/components/ui/MultiLineChart';

import type { HistoryPoint, MarketHistory } from '../schemas/market.schemas';

/**
 * As séries da aba Mercado como o gráfico as quer. Só muda o formato (valor → value) e escolhe
 * quais entram: as contas vêm prontas da API.
 */

export const HISTORY_PERIODS = [
  { months: 12, label: '12 meses' },
  { months: 36, label: '3 anos' },
  { months: 0, label: 'Tudo' },
] as const;
export type HistoryMonths = (typeof HISTORY_PERIODS)[number]['months'];

export const DEFAULT_HISTORY_MONTHS: HistoryMonths = 12;

/** O período da URL (`meses`): só vale um dos oferecidos; o resto cai no padrão. */
export function parseHistoryMonths(value: string | null): HistoryMonths {
  const months = value === null ? NaN : Number(value);
  return HISTORY_PERIODS.find((p) => p.months === months)?.months ?? DEFAULT_HISTORY_MONTHS;
}

const toPoints = (points: HistoryPoint[]) => points.map((p) => ({ data: p.data, value: p.valor }));

/** Selic meta em degraus, CDI em 12 meses e a Selic de fim de ano do Focus. */
export function ratesSeries(h: MarketHistory): LineSeries[] {
  const series: LineSeries[] = [
    {
      key: 'selic',
      label: 'Selic meta',
      tone: 'primary',
      step: true,
      points: toPoints(h.juros.selic_meta),
    },
    {
      key: 'cdi',
      label: 'CDI acumulado em 12 meses',
      tone: 'gold',
      points: toPoints(h.juros.cdi_12m),
    },
    {
      key: 'selic-focus',
      label: 'Selic, projeção do Focus (fim do ano)',
      tone: 'primary',
      projection: true,
      points: toPoints(h.juros.selic_focus),
    },
  ];
  return series.filter((s) => s.points.length > 0);
}

export const INFLATION_OPTIONAL = [
  { key: 'igpm', label: 'IGP-M' },
  { key: 'incc', label: 'INCC' },
] as const;
export type InflationOptional = (typeof INFLATION_OPTIONAL)[number]['key'];

/** O IPCA sempre entra; o IGP-M e o INCC, quando escolhidos. A projeção acompanha a série. */
export function inflationSeries(h: MarketHistory, shown: InflationOptional[]): LineSeries[] {
  const out: LineSeries[] = [
    {
      key: 'ipca',
      label: 'IPCA 12 meses',
      tone: 'primary',
      points: toPoints(h.inflacao.ipca_12m),
    },
    {
      key: 'ipca-focus',
      label: 'IPCA, projeção do Focus',
      tone: 'primary',
      projection: true,
      points: toPoints(h.inflacao.ipca_focus),
    },
  ];
  if (shown.includes('igpm')) {
    out.push(
      { key: 'igpm', label: 'IGP-M 12 meses', tone: 'gold', points: toPoints(h.inflacao.igpm_12m) },
      {
        key: 'igpm-focus',
        label: 'IGP-M, projeção do Focus',
        tone: 'gold',
        projection: true,
        points: toPoints(h.inflacao.igpm_focus),
      }
    );
  }
  if (shown.includes('incc')) {
    out.push({
      key: 'incc',
      label: 'INCC 12 meses',
      tone: 'soft',
      points: toPoints(h.inflacao.incc_12m),
    });
  }
  return out.filter((s) => s.points.length > 0);
}

/**
 * O juro real: o esperado a cada pesquisa do Focus e o realizado a cada mês. O realizado é mensal
 * num gráfico de datas diárias, então vale até o mês seguinte na dica.
 */
export function realRateSeries(h: MarketHistory): LineSeries[] {
  const series: LineSeries[] = [
    {
      key: 'real-esperado',
      label: 'Esperado (Selic meta contra o IPCA do Focus)',
      tone: 'primary',
      points: toPoints(h.juro_real.esperado),
    },
    {
      key: 'real-realizado',
      label: 'Realizado (CDI contra o IPCA, 12 meses)',
      tone: 'gold',
      reachDays: 31,
      points: toPoints(h.juro_real.realizado),
    },
  ];
  return series.filter((s) => s.points.length > 0);
}

export const FX_OPTIONAL = [{ key: 'euro', label: 'Euro' }] as const;
export type FxOptional = (typeof FX_OPTIONAL)[number]['key'];

/** O dólar sempre entra, com o câmbio de fim de ano do Focus; o euro, quando escolhido. */
export function fxSeries(h: MarketHistory, shown: FxOptional[]): LineSeries[] {
  const series: LineSeries[] = [
    { key: 'usd', label: 'Dólar (PTAX venda)', tone: 'primary', points: toPoints(h.cambio.dolar) },
    {
      key: 'usd-focus',
      label: 'Dólar, projeção do Focus (fim do ano)',
      tone: 'primary',
      projection: true,
      points: toPoints(h.cambio.dolar_focus),
    },
  ];
  if (shown.includes('euro')) {
    series.push({
      key: 'eur',
      label: 'Euro (PTAX venda)',
      tone: 'gold',
      points: toPoints(h.cambio.euro),
    });
  }
  return series.filter((s) => s.points.length > 0);
}

/** O último ponto de uma série, para a frase de resumo acima do gráfico. */
export const lastPoint = (points: HistoryPoint[]): HistoryPoint | null =>
  points[points.length - 1] ?? null;
