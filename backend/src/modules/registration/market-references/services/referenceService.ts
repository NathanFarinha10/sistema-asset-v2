import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import { loadExtraHolidays } from '@shared/database/calendarHolidays';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as market from '../repositories/marketRepository';
import * as repository from '../repositories/referenceRepository';
import { BACKFILL_FROM, type SeriesKind } from '../utils/catalog';
import { isStale } from '../utils/indices';
import {
  calendarYear,
  checkCorrection,
  checkHoliday,
  checkNewSeries,
  type CalendarId,
} from '../utils/references';
import { parseSgs } from '../utils/sources';

import { CURVE_SOURCE } from './marketService';
import { fetchSgs } from './sourceClient';

/**
 * Cadastro › Índices, curvas e calendários (decisões do usuário de 11/11/2026). A série nova é
 * do SGS do BCB e já nasce com o histórico; corrigir um ponto pede a aprovação de outra pessoa
 * e não reescreve o que a fonte publicou; o feriado lançado na praça nacional passa a contar
 * nos dias úteis.
 */

export const QUOTE_CORRECTION = 'correcao_de_ponto';
const correctionKey = (seriesId: string, date: string) => `ponto:${seriesId}:${date}`;

const seriesNotFound = () =>
  new AppError('Série não encontrada.', 404, { code: 'SERIE_NAO_ENCONTRADA' });

const formatValue = (value: number | null) =>
  value === null ? 'sem ponto' : value.toLocaleString('pt-BR', { maximumFractionDigits: 10 });
const brDay = (iso: string) => iso.split('-').reverse().join('/');

export const referenceService = {
  /** As séries com a cobertura, a cobertura das curvas e do Focus, e a última coleta. */
  async overview(now = new Date()) {
    const today = dayInSaoPaulo(now);
    const [series, coverage, corrections, pending, curve, focus, collection] = await Promise.all([
      repository.allSeries(),
      repository.quoteCoverage(),
      repository.correctionCounts(),
      pendingApprovalKeys(QUOTE_CORRECTION),
      repository.curveCoverage(CURVE_SOURCE),
      repository.focusCoverage(),
      repository.lastCollection(),
    ]);
    const rows = await Promise.all(
      series.map(async (s) => {
        const c = coverage.get(s.id) ?? { points: 0, first: null, last: null };
        const [last] = await repository.points(s.id, today, 1);
        return {
          series: s,
          coverage: c,
          last: last ?? null,
          corrections: corrections.get(s.id) ?? 0,
          pending: [...pending.keys()].filter((k) => k.startsWith(`ponto:${s.id}:`)).length,
          stale: s.active && isStale(s.kind as SeriesKind, last?.date ?? null, today),
        };
      }),
    );
    return { today, rows, curve, focus, collection };
  },

  async points(seriesId: string, limit: number, now = new Date()) {
    const series = await repository.findSeries(seriesId);
    if (!series) throw seriesNotFound();
    const [rows, pending] = await Promise.all([
      repository.points(seriesId, dayInSaoPaulo(now), limit),
      pendingApprovalKeys(QUOTE_CORRECTION),
    ]);
    const people = await repository.userNames(
      rows.flatMap((r) =>
        r.correction ? [r.correction.requestedBy, r.correction.approvedBy] : [],
      ),
    );
    const prefix = `ponto:${seriesId}:`;
    const waiting = [...pending.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, requestId]) => ({ date: key.slice(prefix.length), requestId }));
    return { series, rows, people, waiting };
  },

  /** Série nova do SGS: confere o número na fonte e já guarda o histórico, numa coleta. */
  async createSeries(
    input: {
      code: string;
      name: string;
      kind: SeriesKind;
      providerCode: string;
      unit: string;
      category: string;
    },
    by: string | null,
    now = new Date(),
  ) {
    const existing = await repository.allSeries();
    // A série criada à mão e encerrada volta a ser coletada, com os pontos que já tinha.
    const ended = existing.find(
      (s) =>
        !s.active &&
        s.createdBy !== null &&
        s.code === input.code &&
        s.providerCode === input.providerCode,
    );
    if (ended) {
      await repository.reactivateSeries(ended.id, {
        name: input.name,
        kind: input.kind,
        unit: input.unit,
        category: input.category,
      });
      return { id: ended.id, points: 0, lastDate: null };
    }
    const check = checkNewSeries(input, existing);
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    let quotes;
    try {
      quotes = parseSgs(await fetchSgs(input.providerCode, BACKFILL_FROM, dayInSaoPaulo(now)));
    } catch (error) {
      throw new AppError(
        `O SGS do Banco Central não devolveu a série ${input.providerCode}: confira o número. (${
          error instanceof Error ? error.message : String(error)
        })`,
        400,
        { code: 'SERIE_NAO_ENCONTRADA_NA_FONTE' },
      );
    }
    if (quotes.length === 0) {
      throw new AppError(
        `A série ${input.providerCode} do SGS não tem ponto desde ${brDay(BACKFILL_FROM)}.`,
        400,
        { code: 'SERIE_SEM_PONTOS' },
      );
    }
    const series = await repository.createSeries({ ...input, createdBy: by });
    const collection = await market.startCollection('manual', by);
    const added = await market.insertQuotes(series.id, quotes, collection.id);
    const lastDate =
      quotes
        .map((q) => q.date)
        .sort()
        .at(-1) ?? null;
    await market.finishCollection(collection.id, [
      { item: series.code, kind: 'serie', ok: true, added, unchanged: 0, revisions: [], lastDate },
    ]);
    return { id: series.id, points: added, lastDate };
  },

  /** Encerra a série criada à mão: deixa de ser coletada, e os pontos ficam. */
  async endSeries(id: string, by: string | null, now = new Date()) {
    const series = await repository.findSeries(id);
    if (!series) throw seriesNotFound();
    if (!series.createdBy) {
      throw new AppError('A série do catálogo da plataforma não se encerra pela tela.', 409, {
        code: 'SERIE_DO_CATALOGO',
      });
    }
    if (!series.active) {
      throw new AppError('A série já está encerrada.', 409, { code: 'SERIE_ENCERRADA' });
    }
    await repository.endSeries(id, by, now);
  },

  /** Pede a correção de um ponto: outra pessoa aprova. */
  async requestCorrection(
    seriesId: string,
    input: { date: string; value: number; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const series = await repository.findSeries(seriesId);
    if (!series) throw seriesNotFound();
    const current = await repository.effectiveValue(seriesId, input.date);
    const check = checkCorrection({
      kind: series.kind as SeriesKind,
      date: input.date,
      value: input.value,
      current,
      today: dayInSaoPaulo(now),
    });
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const requestId = await openApprovalRequest({
      kind: QUOTE_CORRECTION,
      subjectType: 'serie_de_mercado',
      subjectId: seriesId,
      subjectLabel: `${series.name}: ponto de ${brDay(input.date)}`,
      fundId: null,
      payload: { series_id: seriesId, date: input.date, value: input.value },
      before: {
        itens: [
          { rotulo: 'Série', valor: `${series.name} (${series.unit})` },
          { rotulo: 'Data do ponto', valor: brDay(input.date) },
          { rotulo: 'Valor hoje', valor: formatValue(current) },
          { rotulo: 'Valor pedido', valor: formatValue(input.value) },
        ],
      },
      after: {
        efeito:
          'O valor pedido passa a valer em todo cálculo que lê a série. O ponto que a fonte publicou continua guardado, e a correção fica no histórico com quem pediu e quem aprovou.',
      },
      reason: input.reason,
      requestedBy: by,
      openKey: correctionKey(seriesId, input.date),
    });
    return { requestId };
  },

  /* ------------------------------------ calendário ------------------------------------ */

  async calendar(year: number) {
    const launched = await repository.launchedHolidays(year);
    const people = await repository.userNames(launched.map((h) => h.createdBy));
    return { ...calendarYear(year, launched), launched, people };
  },

  async addHoliday(input: { calendar: CalendarId; date: string; name: string }, by: string | null) {
    const check = checkHoliday(input, await repository.launchedOn(input.date));
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    const id = await repository.createHoliday({ ...input, createdBy: by });
    await loadExtraHolidays();
    return id;
  },

  async withdrawHoliday(id: string, by: string | null, now = new Date()) {
    const holiday = await repository.findHoliday(id);
    if (!holiday || holiday.withdrawnAt) {
      throw new AppError('Feriado não encontrado, ou já retirado.', 404, {
        code: 'FERIADO_NAO_ENCONTRADO',
      });
    }
    await repository.withdrawHoliday(id, by, now);
    await loadExtraHolidays();
  },
};

/** O executor do pedido de correção de ponto, registrado no `app.ts`. */
export const quoteCorrectionExecutor: ApprovalExecutor = {
  kind: QUOTE_CORRECTION,
  label: 'Correção de ponto de série',
  capability: 'editar_cadastro',
  whereToSee: (request) => `/desenvolvimento/mercado?serie=${request.subjectId}`,
  async execute(request) {
    const payload = request.payload as { series_id: string; date: string; value: number };
    const series = await repository.findSeries(payload.series_id);
    if (!series) throw seriesNotFound();
    // Confere de novo: o ponto pode ter mudado desde o pedido.
    const current = await repository.effectiveValue(payload.series_id, payload.date);
    const check = checkCorrection({
      kind: series.kind as SeriesKind,
      date: payload.date,
      value: payload.value,
      current,
      today: dayInSaoPaulo(new Date()),
    });
    if (!check.ok) throw new AppError(check.message, 409, { code: check.code });
    const id = await repository.insertCorrection({
      seriesId: payload.series_id,
      date: payload.date,
      previousValue: current,
      value: payload.value,
      reason: request.reason,
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
    });
    return { correcao_id: id, serie: series.code, data: payload.date, valor: payload.value };
  },
};
