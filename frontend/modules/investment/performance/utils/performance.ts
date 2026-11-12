import { formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import {
  WINDOW_IDS,
  createBenchmarkBodySchema,
  type Benchmark,
  type BenchmarkRow,
  type BenchmarkType,
  type CatalogClass,
  type Comparison,
  type CreateBenchmarkBody,
  type IndexOption,
  type MonthlyRow,
  type PerformanceWindow,
  type RankingClass,
  type SeriesGap,
  type SeriesPoint,
  type WholeSeries,
  type WindowId,
} from '../schemas/performance.schemas';

import type { ChartPoint } from './performanceChart';

export const ROUTE = '/operacao/controle/performance';
export const EVENTS_ROUTE = '/operacao/backoffice/eventos';

/** "Fundo › Classe". */
export function classLabel(fund: string | null, className: string | null): string {
  return [fund, className].filter((part): part is string => Boolean(part)).join(' › ');
}

/** Link para os eventos de cota da classe. */
export function eventsHref(classId: string): string {
  return `${EVENTS_ROUTE}?classe=${encodeURIComponent(classId)}`;
}

/* ------------------------------------------------------------------ URL */

export type View = 'ranking' | 'benchmarks';
export const VIEWS: View[] = ['ranking', 'benchmarks'];
export const VIEW_LABELS: Record<View, string> = { ranking: 'Ranking', benchmarks: 'Benchmarks' };

export const DEFAULT_WINDOW: WindowId = 'ano';

/** Lê a visão da URL; valor desconhecido cai em "ranking". */
export function parseView(raw: string | null): View {
  return VIEWS.find((view) => view === raw) ?? 'ranking';
}

/** Lê a janela da URL; valor desconhecido cai em "no ano". */
export function parseWindow(raw: string | null): WindowId {
  return WINDOW_IDS.find((id) => id === raw) ?? DEFAULT_WINDOW;
}

/**
 * Aplica mudanças à query: valor vazio ou nulo remove o parâmetro. Tudo o que não é citado
 * (data, conhecido, mesa e fluxo da faixa) permanece como estava.
 */
export function updateQuery(search: string, change: Record<string, string | null>): string {
  const next = new URLSearchParams(search);
  for (const [key, value] of Object.entries(change)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next.toString();
}

/** Endereço da página com a query alterada. */
export function hrefWith(
  pathname: string,
  search: string,
  change: Record<string, string | null>
): string {
  const text = updateQuery(search, change);
  return text ? `${pathname}?${text}` : pathname;
}

/** Chaves dos recursos: levam a data e a versão, para recarregar ao mudar a faixa ou escrever. */
export function rankingKey(asOf: string | null, version: number): string {
  return `ranking|${asOf ?? ''}#${version}`;
}

export function parseRankingKey(key: string): string | null {
  const end = key.lastIndexOf('#');
  const body = end < 0 ? key : key.slice(0, end);
  const date = body.slice(body.indexOf('|') + 1);
  return date === '' ? null : date;
}

export function detailKey(classId: string, asOf: string | null, version: number): string {
  return `class:${classId}|${asOf ?? ''}#${version}`;
}

export function parseDetailKey(key: string): { classId: string; asOf: string | null } {
  const hash = key.lastIndexOf('#');
  const body = key.slice('class:'.length, hash < 0 ? undefined : hash);
  const bar = body.lastIndexOf('|');
  if (bar < 0) return { classId: body, asOf: null };
  const date = body.slice(bar + 1);
  return { classId: body.slice(0, bar), asOf: date === '' ? null : date };
}

/* ---------------------------------------------------------------- leitura */

export const NO_BENCHMARK_SERIES = 'sem série do benchmark no período';

const plain = (value: number, max = 1) =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: max });

/**
 * A leitura da comparação: "125% do CDI" quando os dois lados são positivos; senão a
 * distância em pontos percentuais. Sem benchmark ou sem série, diz que não há.
 */
export function comparisonReading(benchmark: Benchmark, comparison: Comparison): string {
  if (!benchmark || !comparison || comparison.benchmark === null) return NO_BENCHMARK_SERIES;
  if (comparison.pct_do_benchmark !== null) {
    return `${plain(comparison.pct_do_benchmark)}% do ${benchmark.nome}`;
  }
  const pp = comparison.excesso_pp;
  if (pp === null) return NO_BENCHMARK_SERIES;
  const amount = formatNumber(Math.abs(pp), 2);
  return pp >= 0
    ? `+${amount} pp sobre o ${benchmark.nome}`
    : `${amount} pp abaixo do ${benchmark.nome}`;
}

/** A comparação foi feita só num trecho da janela. */
export function isTrimmed(comparison: Comparison): boolean {
  return comparison !== null && (comparison.recortada_inicio || comparison.recortada_fim);
}

export function trimTitle(comparison: Comparison): string {
  if (!comparison) return '';
  return `Comparado de ${formatDate(comparison.de)} a ${formatDate(comparison.ate)}: o benchmark só existe nesse trecho.`;
}

/** O aviso de recorte da série inteira, com as datas em que a série do benchmark existe. */
export function coverageNotice(
  benchmark: Benchmark,
  comparison: Comparison,
  coverage: { de: string | null; ate: string | null }
): string | null {
  if (!benchmark || !comparison || !isTrimmed(comparison)) return null;
  const parts = [`Comparado de ${formatDate(comparison.de)} a ${formatDate(comparison.ate)}.`];
  if (comparison.recortada_inicio && coverage.de) {
    parts.push(`A série do ${benchmark.nome} começa em ${formatDate(coverage.de)}.`);
  }
  if (comparison.recortada_fim && coverage.ate) {
    parts.push(`A série do ${benchmark.nome} vai até ${formatDate(coverage.ate)}.`);
  }
  return parts.join(' ');
}

export function partialTitle(item: Pick<PerformanceWindow, 'base'>): string {
  return `conta desde ${formatDate(item.base)}: a série começa depois do início da janela`;
}

/** Aviso do ranking quando as classes terminam em datas diferentes. */
export function referenceNotice(dates: string[]): string | null {
  if (dates.length < 2) return null;
  const sorted = [...dates].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return null;
  return `As classes estão em datas diferentes (de ${formatDate(first)} a ${formatDate(last)}): cada uma conta até a sua última carteira. O ranking compara retornos de janelas que terminam em dias diferentes.`;
}

/** Quantos dias corridos de atraso contra a classe mais recente já merecem a marca. */
export const LAG_DAYS = 10;

/**
 * A última carteira da classe está bem atrás da mais recente entre as classes. Um ou dois dias
 * de diferença são o ritmo normal de chegada dos arquivos, e a classe encerrada termina onde
 * terminou: nenhum dos dois é atraso.
 */
export function isLagging(date: string | null, dates: string[], ended = false): boolean {
  if (date === null || ended || dates.length < 2) return false;
  const latest = [...dates].sort()[dates.length - 1];
  if (latest === undefined) return false;
  const gap = (Date.parse(`${latest}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  return gap > LAG_DAYS;
}

export function plural(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** "do pico de … ao vale de …; recuperado em …" ou "ainda não recuperado". */
export function drawdownText(series: WholeSeries): string | null {
  if (!series.drawdown_pico || !series.drawdown_vale) return null;
  const path = `do pico de ${formatDate(series.drawdown_pico)} ao vale de ${formatDate(series.drawdown_vale)}`;
  return series.drawdown_recuperacao
    ? `${path}; recuperado em ${formatDate(series.drawdown_recuperacao)}`
    : `${path}; ainda não recuperado`;
}

export function gapText(gap: SeriesGap): string {
  return `De ${formatDate(gap.ultima_antes)} a ${formatDate(gap.primeira_depois)}, ${plural(gap.dias_corridos, 'dia sem cota', 'dias sem cota')}: o retorno desse intervalo aparece como um dia só (${formatPercent(gap.variacao_da_cota, 2, true)}).`;
}

/* ---------------------------------------------------------------- ranking */

export interface RankRow {
  cls: RankingClass;
  window: PerformanceWindow | null;
  /** Posição entre as classes que têm a janela; nulo para as que não têm. */
  position: number | null;
}

const compareLabel = (a: RankingClass, b: RankingClass) =>
  classLabel(a.fundo, a.classe).localeCompare(classLabel(b.fundo, b.classe), 'pt-BR');

/** Ordena pelo retorno da janela, do maior para o menor; sem a janela, vai para o fim. */
export function rankClasses(classes: RankingClass[], windowId: WindowId): RankRow[] {
  const ranked: { cls: RankingClass; window: PerformanceWindow }[] = [];
  const rest: RankingClass[] = [];
  for (const cls of classes) {
    const found = cls.janelas.find((item) => item.janela === windowId);
    if (found) ranked.push({ cls, window: found });
    else rest.push(cls);
  }
  ranked.sort((a, b) => b.window.retorno - a.window.retorno || compareLabel(a.cls, b.cls));
  rest.sort(compareLabel);
  return [
    ...ranked.map((row, index) => ({ cls: row.cls, window: row.window, position: index + 1 })),
    ...rest.map((cls) => ({ cls, window: null, position: null })),
  ];
}

/* ------------------------------------------------------------------- gráfico */

export type ChartMode = 'trecho' | 'inteira';
type ChartSource = Pick<SeriesPoint, 'data' | 'acumulado' | 'benchmark_acumulado'>;

/** Índice do primeiro ponto com benchmark; -1 sem trecho comparável. */
export function comparableStart(points: ChartSource[]): number {
  return points.findIndex((point) => point.benchmark_acumulado !== null);
}

/**
 * No trecho comparável, a classe é rebaseada para começar no mesmo ponto do benchmark:
 * (1 + acumulado) ÷ (1 + acumulado no primeiro ponto com benchmark) − 1. Na série inteira,
 * o acumulado vai como veio.
 */
export function buildChartPoints(points: ChartSource[], mode: ChartMode): ChartPoint[] {
  const start = comparableStart(points);
  const base = start >= 0 ? points[start] : undefined;
  if (mode === 'trecho' && base && 1 + base.acumulado !== 0) {
    const factor = 1 + base.acumulado;
    return points.slice(start).map((point) => ({
      data: point.data,
      fundo: (1 + point.acumulado) / factor - 1,
      benchmark: point.benchmark_acumulado,
    }));
  }
  return points.map((point) => ({
    data: point.data,
    fundo: point.acumulado,
    benchmark: point.benchmark_acumulado,
  }));
}

export const TABLE_RECENT = 60;
export const TABLE_MAX = 400;

/** As linhas da tabela da série, da mais nova à mais antiga: 60 por padrão, no máximo 400. */
export function seriesTableRows<T>(
  series: T[],
  showAll: boolean
): { rows: T[]; total: number; truncated: boolean } {
  const limit = showAll ? TABLE_MAX : TABLE_RECENT;
  const rows = series.slice(-limit).reverse();
  return { rows, total: series.length, truncated: series.length > rows.length };
}

/* ------------------------------------------------------------ rentabilidade */

export const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export interface MatrixCell {
  retorno: number;
  benchmark: number | null;
  firstPartial: boolean;
  incomplete: boolean;
}

export interface MatrixRow {
  year: string;
  /** Doze células, de janeiro a dezembro; nulo no mês sem dado. */
  cells: (MatrixCell | null)[];
  /** Produto dos meses do ano: ∏(1 + r) − 1. */
  yearReturn: number | null;
}

/** A matriz ano × mês da lâmina, do ano mais recente ao mais antigo. */
export function buildMonthlyMatrix(months: MonthlyRow[]): MatrixRow[] {
  const byYear = new Map<string, (MatrixCell | null)[]>();
  for (const month of months) {
    const [year, number] = month.mes.split('-');
    const index = Number(number) - 1;
    if (!year || !(index >= 0 && index < 12)) continue;
    let cells = byYear.get(year);
    if (!cells) {
      cells = Array.from({ length: 12 }, (): MatrixCell | null => null);
      byYear.set(year, cells);
    }
    cells[index] = {
      retorno: month.retorno,
      benchmark: month.benchmark,
      firstPartial: month.primeiro_mes_parcial,
      incomplete: month.mes_incompleto,
    };
  }
  return [...byYear.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, cells]) => {
      const filled = cells.filter((cell): cell is MatrixCell => cell !== null);
      const yearReturn =
        filled.length === 0 ? null : filled.reduce((acc, cell) => acc * (1 + cell.retorno), 1) - 1;
      return { year, cells, yearReturn };
    });
}

/* ---------------------------------------------------------------- benchmarks */

export const TYPE_LABELS: Record<BenchmarkType, string> = {
  indice: 'Índice puro',
  percentual: '% do índice',
  spread: 'Índice + spread',
};

const typed = (value: number) => plain(value, 4);

/** Prévia do nome: "CDI", "110% do CDI", "IPCA + 6% a.a."; incompleto vira nulo. */
export function benchmarkName(input: {
  type: BenchmarkType | '';
  index: string;
  percentage: number | null;
  spread: number | null;
}): string | null {
  if (input.type === '' || input.index === '') return null;
  if (input.type === 'indice') return input.index;
  if (input.type === 'percentual') {
    return input.percentage === null ? null : `${typed(input.percentage)}% do ${input.index}`;
  }
  return input.spread === null ? null : `${input.index} + ${typed(input.spread)}% a.a.`;
}

/** Lê um número digitado: "1.234,56" ou "1234.56". Vazio ou inválido vira nulo. */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/\s/g, '');
  if (clean === '') return null;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Índices que o tipo aceita: "% do índice" só vale para taxa diária. */
export function indicesForType(indices: IndexOption[], type: BenchmarkType | ''): IndexOption[] {
  return type === 'percentual' ? indices.filter((item) => item.tipo === 'taxa_diaria') : indices;
}

export interface BenchmarkForm {
  classId: string;
  type: BenchmarkType | '';
  index: string;
  percentage: string;
  spread: string;
  since: string;
  source: string;
}

export function initialBenchmarkForm(classId: string): BenchmarkForm {
  return { classId, type: '', index: '', percentage: '', spread: '', since: '', source: '' };
}

export type BuildResult = { ok: true; body: CreateBenchmarkBody } | { ok: false; message: string };

const fail = (message: string): BuildResult => ({ ok: false, message });

/** Monta o corpo de `POST /benchmarks`; devolve a mensagem do primeiro problema. */
export function buildBenchmarkBody(
  form: BenchmarkForm,
  indices: IndexOption[],
  today: string
): BuildResult {
  if (!form.classId) return fail('Escolha a classe.');
  if (form.type === '') return fail('Escolha o tipo do benchmark.');
  if (!indicesForType(indices, form.type).some((item) => item.codigo === form.index)) {
    return fail(
      form.type === 'percentual'
        ? 'Para “% do índice”, escolha um índice de taxa diária.'
        : 'Escolha o índice.'
    );
  }
  let extra: { percentual?: number; spread?: number } = {};
  if (form.type === 'percentual') {
    const percentage = parseDecimal(form.percentage);
    if (percentage === null || percentage <= 0) return fail('Informe o percentual do índice.');
    extra = { percentual: percentage };
  } else if (form.type === 'spread') {
    const spread = parseDecimal(form.spread);
    if (spread === null) return fail('Informe o spread ao ano.');
    extra = { spread };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.since)) return fail('Informe a data de início.');
  if (form.since > today) return fail('O benchmark não pode começar no futuro.');
  const parsed = createBenchmarkBodySchema.safeParse({
    classe_id: form.classId,
    tipo: form.type,
    indice: form.index,
    ...extra,
    vigente_desde: form.since,
    origem: form.source.trim(),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Confira os campos.');
  return { ok: true, body: parsed.data };
}

/** Benchmark em vigor: o que não tem data de fim. */
export function isCurrent(row: BenchmarkRow): boolean {
  return row.vigente_ate === null;
}

/** Classes sem benchmark vigente: comparadas com o CDI, provisório. */
export function classesWithoutBenchmark(
  classes: CatalogClass[],
  benchmarks: BenchmarkRow[]
): CatalogClass[] {
  const covered = new Set(benchmarks.filter(isCurrent).map((row) => row.classe_id));
  return classes.filter((cls) => !covered.has(cls.classe_id));
}
