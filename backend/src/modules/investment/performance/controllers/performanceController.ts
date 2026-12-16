import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { metric } from '@shared/domain/metrics';

import type { AsOfQuery, BenchmarkBody, EndBenchmarkBody } from '../schemas/performanceSchemas';
import {
  performanceService,
  type ClassWindow,
  type ResolvedBenchmark,
} from '../services/performanceService';
import {
  benchmarkLabel,
  BENCHMARK_KINDS,
  PERFORMANCE_METHOD_VERSION,
  WINDOW_LABELS,
  WINDOWS,
  type BenchmarkKind,
  type WindowComparison,
} from '../utils/performance';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const METRIC_IDS = [
  'retorno_na_janela',
  'retorno_anualizado',
  'volatilidade_anualizada',
  'drawdown_maximo',
  'excesso_sobre_o_benchmark',
];
const metricsOut = () =>
  METRIC_IDS.map((id) => {
    const m = metric(id);
    return { id: m.id, nome: m.name, definicao: m.definition, formula: m.formula, selo: m.seal };
  });

const comparisonOut = (c: WindowComparison | null) =>
  c
    ? {
        de: c.from,
        ate: c.to,
        recortada_inicio: c.cutStart,
        recortada_fim: c.cutEnd,
        retorno_no_trecho: c.return,
        benchmark: c.benchmark,
        excesso_pp: c.excess,
        pct_do_benchmark: c.percentOfBenchmark,
      }
    : null;

const windowOut = (w: ClassWindow) => ({
  janela: w.window,
  nome: WINDOW_LABELS[w.window],
  fronteira: w.boundary,
  base: w.base,
  cota_base: w.baseQuota,
  fim: w.end,
  cota_fim: w.endQuota,
  retorno: w.return,
  parcial: w.partial,
  comparacao: comparisonOut(w.comparison),
});

const benchmarkOut = (b: ResolvedBenchmark | null) =>
  b
    ? {
        id: b.id,
        nome: b.label,
        tipo: b.spec.kind,
        indice: b.spec.indexCode,
        provisorio: b.provisional,
        vigente_desde: b.validFrom,
        origem: b.note,
      }
    : null;

const className = (label: { className: string; ended: boolean }) =>
  label.ended ? `${label.className} (encerrada)` : label.className;

/** Todas as subclasses numa data: o retorno em cada janela contra o benchmark de cada uma. */
export const getRanking: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as AsOfQuery;
    const r = await performanceService.ranking(await getManagerScope(req), query.data ?? null);
    res.json({
      performance: {
        versao: PERFORMANCE_METHOD_VERSION,
        data: r.asOf,
        datas_de_referencia: r.references,
        janelas: WINDOWS.map((id) => ({ id, nome: WINDOW_LABELS[id] })),
        metricas: metricsOut(),
        classes: r.rows.map((row) => ({
          classe_id: row.label.classId,
          classe: className(row.label),
          encerrada: row.label.ended,
          fundo_id: row.label.fundId,
          fundo: row.label.fundName,
          data_de_referencia: row.reference,
          primeira_carteira: row.first,
          carteiras: row.portfolios,
          benchmark: benchmarkOut(row.benchmark),
          janelas: row.windows.map(windowOut),
          eventos_fora_do_ajuste: row.skippedEvents,
          candidatos_a_evento: row.candidates,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Uma subclasse por inteiro. */
export const getClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as AsOfQuery;
    const d = await performanceService.classDetail(
      await getManagerScope(req),
      req.params.id,
      query.data ?? null,
    );
    const s = d.stats;
    res.json({
      classe: {
        versao: PERFORMANCE_METHOD_VERSION,
        classe_id: d.label.classId,
        classe: className(d.label),
        encerrada: d.label.ended,
        fundo_id: d.label.fundId,
        fundo: d.label.fundName,
        data: d.asOf,
        data_de_referencia: d.reference,
        benchmark: benchmarkOut(d.benchmark),
        cobertura_do_benchmark: { de: d.cover.first, ate: d.cover.last },
        metricas: metricsOut(),
        serie_inteira: {
          de: s.first,
          ate: s.last,
          carteiras: d.points.length,
          dias_uteis: s.businessDays,
          retorno: s.periodReturn,
          anualizado: s.annualized,
          volatilidade: s.volatility,
          drawdown_maximo: s.maxDrawdown,
          drawdown_pico: s.drawdownPeak,
          drawdown_vale: s.drawdownTrough,
          drawdown_recuperacao: s.drawdownRecovery,
          dias_positivos: s.positiveDays,
          dias_negativos: s.negativeDays,
          melhores_dias: s.best.map((x) => ({ data: x.date, retorno: x.return })),
          piores_dias: s.worst.map((x) => ({ data: x.date, retorno: x.return })),
          comparacao: comparisonOut(d.whole),
        },
        janelas: d.windows.map(windowOut),
        mensal: d.months.map((m) => ({
          mes: m.month,
          de: m.from,
          ate: m.to,
          retorno: m.return,
          benchmark: m.benchmark,
          primeiro_mes_parcial: m.firstPartial,
          mes_incompleto: m.incomplete,
        })),
        pontos: s.points.map((point) => ({
          data: point.date,
          cota_ajustada: point.quota,
          cota_do_arquivo: d.rawByDate.get(point.date) ?? null,
          retorno_no_dia: point.daily,
          acumulado: point.cumulative,
          drawdown: point.drawdown,
          benchmark_acumulado: d.benchmarkAt.get(point.date) ?? null,
        })),
        avisos: {
          lacunas: d.gaps.map((g) => ({
            ultima_antes: g.lastBefore,
            primeira_depois: g.firstAfter,
            dias_corridos: g.calendarDays,
            variacao_da_cota: g.quotaChange,
          })),
          eventos_fora_do_ajuste: d.adjusted.skipped.map((e) => ({
            data: e.eventDate,
            tipo: e.kind,
            motivo: e.reason,
          })),
          eventos_aplicados: d.adjusted.applied.length,
          candidatos_a_evento: d.candidates,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Os benchmarks cadastrados, as subclasses e os índices disponíveis. */
export const getBenchmarks: RequestHandler = async (req, res, next) => {
  try {
    const b = await performanceService.benchmarkList(await getManagerScope(req));
    const classOf = new Map(b.classes.map((c) => [c.classId, c]));
    res.json({
      tipos: BENCHMARK_KINDS.map((id) => ({
        id,
        nome:
          id === 'indice' ? 'Índice puro' : id === 'percentual' ? '% do índice' : 'Índice + spread',
      })),
      indices: [...b.indexes.values()].map((i) => ({ codigo: i.code, nome: i.name, tipo: i.kind })),
      classes: b.classes.map((c) => ({
        classe_id: c.classId,
        classe: className(c),
        fundo: c.fundName,
      })),
      benchmarks: b.list.map((item) => {
        const c = classOf.get(item.classId);
        const index = b.indexes.get(item.indexCode);
        return {
          id: item.id,
          classe_id: item.classId,
          classe: c ? className(c) : null,
          fundo: c?.fundName ?? null,
          nome: benchmarkLabel(
            {
              kind: item.kind as BenchmarkKind,
              indexCode: item.indexCode,
              seriesKind: index?.kind ?? 'taxa_diaria',
              percent: item.percent,
              spread: item.spread,
            },
            index?.name ?? item.indexCode,
          ),
          tipo: item.kind,
          indice: item.indexCode,
          percentual: item.percent,
          spread: item.spread,
          vigente_desde: item.validFrom,
          vigente_ate: item.validTo,
          origem: item.note,
          cadastrado_por: item.createdBy ? (b.people.get(item.createdBy) ?? null) : null,
          cadastrado_em: item.createdAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const postBenchmark: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as BenchmarkBody;
    const id = await performanceService.createBenchmark(
      await getManagerScope(req),
      {
        classId: b.classe_id,
        kind: b.tipo,
        indexCode: b.indice,
        percent: b.percentual,
        spread: b.spread,
        validFrom: b.vigente_desde,
        note: b.origem,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndBenchmark: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EndBenchmarkBody;
    await performanceService.endBenchmark(
      await getManagerScope(req),
      req.params.id,
      b.ate,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
