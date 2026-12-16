import { dayInSaoPaulo } from '@shared/domain/calendar';
import { adjustQuota, eventCandidates, type QuotaEvent } from '@shared/domain/quotaEvents';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/performanceRepository';
import type { MarketIndex, StoredBenchmark } from '../repositories/performanceRepository';
import {
  benchmarkLabel,
  benchmarkReturn,
  cleanSeries,
  compareWindow,
  coverage,
  gaps,
  monthlyTable,
  stats,
  windowReturn,
  WINDOWS,
  type BenchmarkKind,
  type BenchmarkSpec,
  type Point,
  type WindowComparison,
  type WindowId,
  type WindowReturn,
} from '../utils/performance';

/**
 * Gestão › Controle › Performance (pacote performance; decisões do usuário de 12/11/2026).
 * O retorno é o da cota ajustada por eventos, numa janela com uma regra só. A subclasse sem
 * benchmark cadastrado é comparada com o CDI, marcado como provisório. A data de referência é
 * por subclasse (a última carteira até a data pedida), e a resposta diz qual é.
 */

const PROVISIONAL_INDEX = 'CDI';

type ClassLabel = Awaited<ReturnType<typeof repository.classes>>[number];

interface Context {
  asOf: string;
  events: Map<string, QuotaEvent[]>;
  indexes: Map<string, MarketIndex>;
  benchmarks: StoredBenchmark[];
}

export interface ResolvedBenchmark {
  spec: BenchmarkSpec;
  index: MarketIndex;
  label: string;
  /** Não há benchmark cadastrado para a subclasse na data: vale o CDI, provisório. */
  provisional: boolean;
  id: string | null;
  validFrom: string | null;
  note: string | null;
}

const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });

async function loadContext(asOf: string): Promise<Context> {
  const [events, indexes, benchmarks] = await Promise.all([
    repository.eventsByClass(),
    repository.marketIndexes(),
    repository.benchmarks(),
  ]);
  return { asOf, events, indexes, benchmarks };
}

/** O benchmark que vale para a subclasse numa data; sem cadastro, o CDI provisório. */
function resolveBenchmark(classId: string, date: string, ctx: Context): ResolvedBenchmark | null {
  const stored = ctx.benchmarks.find(
    (b) =>
      b.classId === classId && b.validFrom <= date && (b.validTo === null || b.validTo >= date),
  );
  const index = ctx.indexes.get(stored?.indexCode ?? PROVISIONAL_INDEX);
  if (!index) return null;
  const spec: BenchmarkSpec = {
    kind: (stored?.kind as BenchmarkKind | undefined) ?? 'indice',
    indexCode: index.code,
    seriesKind: index.kind,
    percent: stored?.percent ?? null,
    spread: stored?.spread ?? null,
  };
  return {
    spec,
    index,
    label: benchmarkLabel(spec, index.name),
    provisional: !stored,
    id: stored?.id ?? null,
    validFrom: stored?.validFrom ?? null,
    note: stored?.note ?? null,
  };
}

export interface ClassWindow extends WindowReturn {
  comparison: WindowComparison | null;
}

async function classPerformance(label: ClassLabel, ctx: Context) {
  const raw = (await repository.quotaSeries(label.classId)).filter((p) => p.date <= ctx.asOf);
  const events = (ctx.events.get(label.classId) ?? []).filter((e) => e.date <= ctx.asOf);
  const adjusted = adjustQuota(raw, events);
  const points: Point[] = cleanSeries(adjusted.series);
  const reference = points[points.length - 1]?.date ?? null;
  const benchmark = reference ? resolveBenchmark(label.classId, reference, ctx) : null;
  const windows: ClassWindow[] = [];
  for (const id of WINDOWS) {
    const w = windowReturn(points, id, ctx.asOf);
    if (!w) continue;
    windows.push({
      ...w,
      comparison: benchmark
        ? compareWindow(points, w.base, w.end, benchmark.spec, benchmark.index.quotes)
        : null,
    });
  }
  return { label, raw, events, adjusted, points, reference, benchmark, windows };
}

export const performanceService = {
  /** Todas as subclasses numa data: o retorno em cada janela, contra o benchmark de cada uma. */
  async ranking(date: string | null) {
    const asOf = date ?? dayInSaoPaulo(new Date());
    const [classes, ctx] = await Promise.all([repository.classes(), loadContext(asOf)]);
    const rows = [];
    for (const label of classes) {
      const p = await classPerformance(label, ctx);
      if (p.points.length === 0) continue;
      rows.push({
        label,
        reference: p.reference,
        portfolios: p.points.length,
        first: p.points[0].date,
        benchmark: p.benchmark,
        windows: p.windows,
        skippedEvents: p.adjusted.skipped.length,
        candidates: eventCandidates(p.raw, p.events).length,
      });
    }
    const references = [...new Set(rows.map((r) => r.reference))].sort();
    return { asOf, rows, references };
  },

  /** Uma subclasse por inteiro: estatísticas, janelas, tabela mensal, gráfico e avisos. */
  async classDetail(classId: string, date: string | null) {
    const asOf = date ?? dayInSaoPaulo(new Date());
    const [classes, ctx] = await Promise.all([repository.classes(), loadContext(asOf)]);
    const label = classes.find((c) => c.classId === classId);
    if (!label) throw notFound('Subclasse', 'CLASSE_NAO_ENCONTRADA');
    const p = await classPerformance(label, ctx);
    if (p.points.length === 0) {
      throw new AppError('Esta subclasse não tem cota até a data pedida.', 404, {
        code: 'SEM_SERIE_DE_COTA',
      });
    }
    const first = p.points[0].date;
    const last = p.points[p.points.length - 1].date;
    const whole = p.benchmark
      ? compareWindow(p.points, first, last, p.benchmark.spec, p.benchmark.index.quotes)
      : null;
    const cover = p.benchmark
      ? coverage(p.benchmark.spec.seriesKind, p.benchmark.index.quotes)
      : { first: null, last: null };

    // A linha do benchmark nasce no início do trecho comparável, no mesmo ponto do fundo.
    const benchmarkAt = new Map<string, number>();
    if (whole && p.benchmark) {
      for (const point of p.points) {
        if (point.date < whole.from || point.date > whole.to) continue;
        benchmarkAt.set(
          point.date,
          benchmarkReturn(p.benchmark.spec, p.benchmark.index.quotes, whole.from, point.date),
        );
      }
    }
    const months = monthlyTable(p.points).map((row) => {
      const covered =
        p.benchmark !== null &&
        cover.first !== null &&
        cover.last !== null &&
        row.from >= cover.first &&
        row.to <= cover.last;
      return {
        ...row,
        benchmark:
          covered && p.benchmark
            ? benchmarkReturn(p.benchmark.spec, p.benchmark.index.quotes, row.from, row.to)
            : null,
      };
    });
    const rawByDate = new Map(p.raw.map((r) => [r.date, r.quotaValue]));
    return {
      ...p,
      asOf,
      stats: stats(p.points),
      rawByDate,
      whole,
      cover,
      benchmarkAt,
      months,
      gaps: gaps(p.points),
      candidates: eventCandidates(p.raw, p.events).length,
    };
  },

  /* ------------------------------------ benchmark ------------------------------------ */

  async benchmarkList() {
    const [classes, list, indexes] = await Promise.all([
      repository.classes(),
      repository.benchmarks(),
      repository.marketIndexes(),
    ]);
    const people = await repository.userNames(list.map((b) => b.createdBy));
    return { classes, list, indexes, people };
  },

  async createBenchmark(
    input: {
      classId: string;
      kind: BenchmarkKind;
      indexCode: string;
      percent: number | null;
      spread: number | null;
      validFrom: string;
      note: string;
    },
    by: string | null,
    now = new Date(),
  ) {
    const [classes, indexes, list] = await Promise.all([
      repository.classes(),
      repository.marketIndexes(),
      repository.benchmarks(),
    ]);
    if (!classes.some((c) => c.classId === input.classId)) {
      throw notFound('Subclasse', 'CLASSE_NAO_ENCONTRADA');
    }
    const index = indexes.get(input.indexCode);
    if (!index) {
      throw new AppError('Índice não encontrado entre as séries de mercado.', 400, {
        code: 'INDICE_INVALIDO',
      });
    }
    if (input.kind === 'percentual') {
      if (index.kind !== 'taxa_diaria') {
        throw new AppError('“% do índice” só vale para taxa diária, como o CDI e a Selic.', 400, {
          code: 'PERCENTUAL_SO_EM_TAXA',
        });
      }
      if (!input.percent || input.percent <= 0) {
        throw new AppError('Informe o percentual (110 para 110% do CDI).', 400, {
          code: 'PERCENTUAL_OBRIGATORIO',
        });
      }
    }
    if (input.kind === 'spread' && (input.spread === null || input.spread === 0)) {
      throw new AppError('Informe o spread ao ano (6 para + 6% a.a.).', 400, {
        code: 'SPREAD_OBRIGATORIO',
      });
    }
    if (input.validFrom > dayInSaoPaulo(now)) {
      throw new AppError('A vigência não pode começar no futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    // O benchmark novo começa depois do que está aberto: a história não se reescreve.
    const open = list.find((b) => b.classId === input.classId && b.validTo === null);
    if (open && open.validFrom >= input.validFrom) {
      throw new AppError(
        `A subclasse já tem benchmark desde ${open.validFrom.split('-').reverse().join('/')}: o novo começa depois dessa data.`,
        409,
        { code: 'VIGENCIA_SOBREPOSTA' },
      );
    }
    return repository.createBenchmark({
      classId: input.classId,
      kind: input.kind,
      indexCode: input.indexCode,
      percent: input.kind === 'percentual' ? input.percent : null,
      spread: input.kind === 'spread' ? input.spread : null,
      validFrom: input.validFrom,
      note: input.note,
      by,
      now,
    });
  },

  async endBenchmark(id: string, until: string | null, by: string | null, now = new Date()) {
    const row = await repository.findBenchmark(id);
    if (!row || row.validTo) {
      throw new AppError('Benchmark não encontrado, ou já encerrado.', 404, {
        code: 'BENCHMARK_NAO_ENCONTRADO',
      });
    }
    const today = dayInSaoPaulo(now);
    const end = until ?? today;
    if (end > today || end < row.validFrom.toISOString().slice(0, 10)) {
      throw new AppError('O fim da vigência fica entre o começo dela e hoje.', 400, {
        code: 'DATA_DE_ENCERRAMENTO_INVALIDA',
      });
    }
    await repository.endBenchmark(id, end, by, now);
  },
};

export type { WindowId };
