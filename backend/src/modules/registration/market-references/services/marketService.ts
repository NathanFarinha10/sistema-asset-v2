import { dayInSaoPaulo, isBusinessDay } from '@shared/domain/calendar';

import * as repository from '../repositories/marketRepository';
import { BACKFILL_FROM, FOCUS_INDICATORS, MARKET_SERIES, type SeriesKind } from '../utils/catalog';
import { focusTable } from '../utils/focus';
import {
  changePoints,
  focusYearEnd,
  rollingDaily12m,
  rollingMonthly12m,
  windowStart,
} from '../utils/history';
import { isStale, summarize, type Quote } from '../utils/indices';
import { newQuotes, parseEttj, parseFocus, parseSgs } from '../utils/sources';

import { fetchEttj, fetchFocus, fetchSgs } from './sourceClient';

/**
 * Coleta e leitura do mercado (pacote dashboard-geral, fase B). A coleta roda pelo botão ou pelo
 * script (decisão do usuário: sem agendador interno). Cada série falha sozinha, e cada coleta
 * fica gravada com o resultado de cada série.
 */

export const CURVE_SOURCE = 'anbima_ettj';
/** O Focus guardado começa aqui na primeira coleta. */
const FOCUS_BACKFILL_FROM = '2025-01-01';
/** A ANBIMA guarda só os últimos dias da ETTJ; a coleta tenta esses dias úteis para trás. */
const ETTJ_LOOKBACK_BUSINESS_DAYS = 7;

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface CollectionResult {
  item: string;
  kind: 'serie' | 'focus' | 'curva';
  ok: boolean;
  added: number;
  unchanged?: number;
  revisions?: { date: string; stored: number; source: number }[];
  lastDate?: string | null;
  error?: string;
}

export const marketService = {
  async collect(trigger: 'manual' | 'script', requestedBy: string | null, now = new Date()) {
    const today = dayInSaoPaulo(now);
    const series = await repository.ensureSeries(MARKET_SERIES);
    const collection = await repository.startCollection(trigger, requestedBy);
    const results: CollectionResult[] = [];

    for (const s of series) {
      try {
        const last = await repository.lastQuoteDate(s.id);
        // Relê os últimos dias para notar revisão da fonte.
        const from = last ? shift(last, s.kind === 'inflacao_mensal' ? -62 : -7) : BACKFILL_FROM;
        const incoming = parseSgs(await fetchSgs(s.providerCode, from, today));
        const existing = await repository.quotesFrom(s.id, from);
        const { toInsert, revisions, unchanged } = newQuotes(existing, incoming);
        const added = await repository.insertQuotes(s.id, toInsert, collection.id);
        results.push({
          item: s.code,
          kind: 'serie',
          ok: true,
          added,
          unchanged,
          revisions,
          lastDate:
            incoming
              .map((q) => q.date)
              .sort()
              .at(-1) ?? last,
        });
      } catch (error) {
        results.push({ item: s.code, kind: 'serie', ok: false, added: 0, error: message(error) });
      }
    }

    for (const indicator of FOCUS_INDICATORS) {
      try {
        const last = await repository.lastFocusDate(indicator);
        const rows = parseFocus(await fetchFocus(indicator, last ?? FOCUS_BACKFILL_FROM));
        const added = await repository.insertFocus(rows, collection.id);
        results.push({
          item: `Focus ${indicator}`,
          kind: 'focus',
          ok: true,
          added,
          lastDate:
            rows
              .map((r) => r.surveyDate)
              .sort()
              .at(-1) ?? last,
        });
      } catch (error) {
        results.push({
          item: `Focus ${indicator}`,
          kind: 'focus',
          ok: false,
          added: 0,
          error: message(error),
        });
      }
    }

    // ETTJ: os dias úteis recentes que ainda não estão guardados.
    try {
      const stored = new Set(await repository.curveDates(CURVE_SOURCE));
      const days: string[] = [];
      for (let d = today; days.length < ETTJ_LOOKBACK_BUSINESS_DAYS; d = shift(d, -1)) {
        if (isBusinessDay(d)) days.push(d);
      }
      let added = 0;
      let lastDate: string | null = [...stored].sort().at(-1) ?? null;
      for (const d of days.filter((x) => !stored.has(x))) {
        const csv = await fetchEttj(d);
        if (!csv.trim()) continue;
        const curve = parseEttj(csv);
        if (await repository.insertCurve(CURVE_SOURCE, curve, collection.id)) {
          added += 1;
          if (!lastDate || curve.date > lastDate) lastDate = curve.date;
        }
      }
      results.push({ item: 'ETTJ ANBIMA', kind: 'curva', ok: true, added, lastDate });
    } catch (error) {
      results.push({
        item: 'ETTJ ANBIMA',
        kind: 'curva',
        ok: false,
        added: 0,
        error: message(error),
      });
    }

    await repository.finishCollection(collection.id, results);
    return { id: collection.id, results };
  },

  /**
   * As séries de juros e de inflação para os gráficos da aba Mercado, numa janela de `months`
   * meses até a data (0 = desde o início da série), com a projeção do Focus de fim de ano. As
   * contas são as de `utils/history`; a tela só desenha.
   */
  async history(date: string, months: number) {
    const from = windowStart(date, months);
    // Os acumulados de 12 meses precisam de mais um ano de pontos antes do início da janela.
    const readFrom = `${Number(date.slice(0, 4)) - 8}-01-01`;
    const [series, focusRows] = await Promise.all([
      repository.seriesList(),
      repository.focusAt(date),
    ]);
    const quotes = await repository.quotesBetween(readFrom, date);
    const of = (code: string): Quote[] => {
      const found = series.find((s) => s.code === code);
      return found ? (quotes.get(found.id) ?? []) : [];
    };
    const focus = focusTable(focusRows, date, FOCUS_INDICATORS);
    const line = (indicator: string) => focus.find((f) => f.indicator === indicator);
    const lastYear = Number(date.slice(0, 4)) + 1;
    return {
      date,
      months,
      surveyDate: focus[0]?.surveyDate ?? null,
      rates: {
        selicTarget: changePoints(of('SELIC_META').filter((q) => q.date >= from)),
        cdi12m: rollingDaily12m(of('CDI'), from),
        selicFocus: focusYearEnd(line('Selic'), lastYear, false),
      },
      inflation: {
        ipca12m: rollingMonthly12m(of('IPCA'), from),
        igpm12m: rollingMonthly12m(of('IGPM'), from),
        incc12m: rollingMonthly12m(of('INCC'), from),
        ipcaFocus: focusYearEnd(line('IPCA'), lastYear, true),
        igpmFocus: focusYearEnd(line('IGP-M'), lastYear, true),
      },
    };
  },

  /** O mercado numa data: séries, Focus, curva e a última coleta. */
  async overview(date: string) {
    const series = await repository.seriesList();
    const from = `${Number(date.slice(0, 4)) - 2}-01-01`;
    const quotes = await repository.quotesBetween(from, date);
    const summaries = series.map((s) => {
      const q = quotes.get(s.id) ?? [];
      const kind = s.kind as SeriesKind;
      const at = summarize(kind, q, date, s.category === 'juros');
      return {
        series: s,
        at,
        stale: isStale(kind, at.last?.date ?? null, date),
      };
    });
    const [focusRows, curve, collections] = await Promise.all([
      repository.focusAt(date),
      repository.curveAt(CURVE_SOURCE, date),
      repository.recentCollections(5),
    ]);
    return {
      date,
      summaries,
      focus: focusTable(focusRows, date, FOCUS_INDICATORS),
      curve,
      collections,
    };
  },
};
