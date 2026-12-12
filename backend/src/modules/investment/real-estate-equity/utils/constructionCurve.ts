import type { FlowRow } from './cashFlow';
import { monthsBetween } from './months';
import { foldText } from './text';

/**
 * A curva de obra, o consolidado do book e a linha do tempo do projeto (pacote real-estate-equity,
 * regras 1.3 e 1.8). Funções puras: o fluxo mensal entra, as curvas saem. O mês de referência é
 * parâmetro (a função não lê o relógio).
 */

export const CONSTRUCTION_METHOD_VERSION = '1.0.0';

export type MilestoneKind =
  'launch' | 'construction_start' | 'construction_end' | 'delivery' | 'other';

export interface Milestone {
  month: string;
  label: string;
  kind: MilestoneKind;
}

export interface ConstructionPoint {
  month: string;
  /** A obra do mês, em módulo. */
  monthly: number;
  cumulative: number;
  /** O acumulado sobre o total, de 0 a 100. */
  pct: number;
  /** Assistência técnica e pós-obra do mês: fora da curva física. */
  postConstructionMonthly: number;
  constructionFeeMonthly: number;
}

export interface ConstructionCurve {
  points: ConstructionPoint[];
  /** De onde saiu a curva: a linha de obra, ou o custo cheio nos projetos legados. */
  basis: 'construction' | 'construction_cost';
  total: number;
  postConstructionTotal: number;
  constructionFeeTotal: number;
  start: string | null;
  end: string | null;
  durationMonths: number;
  peak: { month: string; value: number } | null;
  milestones: Milestone[];
  /** Onde o projeto está no mês de referência; nulo antes do primeiro mês do fluxo. */
  today: { month: string; pct: number; phase: 'pre' | 'construction' | 'post' } | null;
  /** O último mês com pós-obra: a assistência técnica se estende muito além das chaves. */
  postConstructionEnd: string | null;
}

/** Classifica o marco da planilha. Texto livre: o que não se reconhece é `other`. */
function milestoneKind(event: string): MilestoneKind {
  const text = foldText(event);
  if (text.includes('fim obra') || text.includes('fim de obra')) return 'construction_end';
  if (
    text.includes('inicio obra') ||
    text.includes('inicio de obra') ||
    text.includes('inicio das obras')
  ) {
    return 'construction_start';
  }
  if (text.includes('entrega') || text.includes('habite-se') || text.includes('habite se')) {
    return 'delivery';
  }
  if (text.includes('lancamento')) return 'launch';
  return 'other';
}

const abs = (v: number | null | undefined) => Math.abs(Number(v ?? 0));

/**
 * A curva de obra do empreendimento, lida do fluxo.
 *
 * **A curva é a linha de obra, não o custo cheio.** O custo de obra soma obra, taxa de obra e
 * pós-obra, e a assistência técnica se arrasta anos depois das chaves: no Santuá a obra termina em
 * 06/2028 e o custo só zera em 11/2032. Nos cinco projetos legados em que as parcelas vêm vazias
 * (Duo, Liv Marista, Natto, Orby, Talk Marista) não há como separar, e a base é o custo cheio (o
 * `basis` diz qual das duas foi usada). Valores entram em módulo: estorno não faz a obra andar
 * para trás. Os marcos vêm da PRIMEIRA ocorrência de cada rótulo (há projeto que repete "Obra" em
 * cada um dos 24 meses de obra).
 */
export function constructionCurve(
  rows: readonly FlowRow[],
  referenceMonth: string,
): ConstructionCurve {
  const ordered = [...rows].sort((a, b) => a.month.localeCompare(b.month));
  const hasParcels = ordered.some(
    (r) => abs(r.construction) > 0 || abs(r.constructionFee) > 0 || abs(r.postConstruction) > 0,
  );
  const basis: ConstructionCurve['basis'] = hasParcels ? 'construction' : 'construction_cost';
  const ofConstruction = (r: FlowRow) =>
    hasParcels ? abs(r.construction) : abs(r.constructionCost);

  const total = ordered.reduce((acc, r) => acc + ofConstruction(r), 0);
  let cumulative = 0;
  const points: ConstructionPoint[] = ordered.map((r) => {
    const monthly = ofConstruction(r);
    cumulative += monthly;
    return {
      month: r.month,
      monthly,
      cumulative,
      pct: total > 0 ? (cumulative / total) * 100 : 0,
      postConstructionMonthly: hasParcels ? abs(r.postConstruction) : 0,
      constructionFeeMonthly: hasParcels ? abs(r.constructionFee) : 0,
    };
  });

  const withWork = points.filter((p) => p.monthly > 0);
  const start = withWork[0]?.month ?? null;
  const end = withWork[withWork.length - 1]?.month ?? null;
  const peak = withWork.reduce<{ month: string; value: number } | null>(
    (best, p) =>
      best === null || p.monthly > best.value ? { month: p.month, value: p.monthly } : best,
    null,
  );
  const withPost = points.filter((p) => p.postConstructionMonthly > 0);

  const seen = new Set<string>();
  const milestones: Milestone[] = [];
  for (const r of ordered) {
    if (!r.event) continue;
    const key = foldText(r.event);
    if (seen.has(key)) continue;
    seen.add(key);
    milestones.push({ month: r.month, label: r.event, kind: milestoneKind(r.event) });
  }

  // O ponto de hoje é o último mês já decorrido: o mês corrente ainda está acontecendo e o
  // seguinte é promessa.
  const elapsed = points.filter((p) => p.month <= referenceMonth);
  const today =
    elapsed.length === 0
      ? null
      : {
          month: referenceMonth,
          pct: elapsed[elapsed.length - 1].pct,
          phase: (start && referenceMonth < start
            ? 'pre'
            : end && referenceMonth > end
              ? 'post'
              : 'construction') as 'pre' | 'construction' | 'post',
        };

  return {
    points,
    basis,
    total,
    postConstructionTotal: points.reduce((acc, p) => acc + p.postConstructionMonthly, 0),
    constructionFeeTotal: points.reduce((acc, p) => acc + p.constructionFeeMonthly, 0),
    start,
    end,
    durationMonths: start && end ? (monthsBetween(start, end) ?? 0) + 1 : 0,
    peak,
    milestones,
    today,
    postConstructionEnd: withPost[withPost.length - 1]?.month ?? null,
  };
}

export interface ConsolidatedConstruction {
  points: { month: string; monthly: number; cumulative: number; pct: number }[];
  total: number;
  start: string | null;
  end: string | null;
  peak: { month: string; value: number } | null;
  /** Quanto da obra do book já foi executado até o mês de referência. */
  todayPct: number | null;
  /** Os projetos cuja curva saiu do custo cheio, por falta das parcelas. */
  fullCostProjects: string[];
}

/**
 * Soma as curvas de obra de vários projetos, cada uma na fatia alocada: o book compra uma parte do
 * projeto, e é essa parte que pesa no caixa dele. O percentual é sobre o total do book (o que se
 * quer saber é quanto de obra a carteira ainda tem pela frente).
 */
export function consolidateConstruction(
  series: readonly { curve: ConstructionCurve; stakePct: number; name: string }[],
  referenceMonth: string,
): ConsolidatedConstruction {
  const byMonth = new Map<string, number>();
  for (const s of series) {
    const weight = s.stakePct / 100;
    for (const p of s.curve.points) {
      if (p.monthly === 0) continue;
      byMonth.set(p.month, (byMonth.get(p.month) ?? 0) + p.monthly * weight);
    }
  }
  const months = [...byMonth.keys()].sort();
  const total = [...byMonth.values()].reduce((acc, v) => acc + v, 0);
  let cumulative = 0;
  const points = months.map((month) => {
    const monthly = byMonth.get(month) as number;
    cumulative += monthly;
    return { month, monthly, cumulative, pct: total > 0 ? (cumulative / total) * 100 : 0 };
  });
  const peak = points.reduce<{ month: string; value: number } | null>(
    (best, p) =>
      best === null || p.monthly > best.value ? { month: p.month, value: p.monthly } : best,
    null,
  );
  const elapsed = points.filter((p) => p.month <= referenceMonth);
  return {
    points,
    total,
    start: points[0]?.month ?? null,
    end: points[points.length - 1]?.month ?? null,
    peak,
    todayPct: elapsed.length > 0 ? elapsed[elapsed.length - 1].pct : points.length > 0 ? 0 : null,
    fullCostProjects: series
      .filter((s) => s.curve.basis === 'construction_cost')
      .map((s) => s.name),
  };
}

export interface ProjectTimeline {
  projectId: string;
  name: string;
  stakePct: number;
  status: string;
  /** A janela do fluxo com movimento: o projeto começa a gastar e termina de receber. */
  start: string | null;
  end: string | null;
  constructionStart: string | null;
  constructionEnd: string | null;
  constructionTotal: number;
  constructionPctToday: number | null;
  launch: string | null;
  delivery: string | null;
  constructionEndMilestone: string | null;
  /** O financiamento à produção: da primeira liberação à última amortização. */
  financingStart: string | null;
  financingEnd: string | null;
  financingMonths: number;
  financingDrawn: number;
  financingRepaid: number;
  /** O mês em que o financiamento é quitado (a última amortização). */
  payoffMonth: string | null;
  /** A última liberação e a primeira amortização: onde o crédito deixa de entrar e começa a sair. */
  drawdownEnd: string | null;
  repaymentStart: string | null;
  /** O previsto: a obra acumulada, em %, de cada mês da janela de obra (antes é 0 e depois é 100). */
  plannedCurve: { month: string; pct: number }[];
  /** O realizado: a última medição de obra de cada mês até o mês de referência, em %. */
  measuredCurve: { month: string; pct: number }[];
  /** A última medição até o mês de referência; nula sem medição. */
  constructionPctMeasured: number | null;
  /**
   * Realizado − previsto no mês da última medição, em pontos percentuais: positivo é obra adiantada.
   * Nulo sem medição ou sem curva de obra.
   */
  constructionDeviation: number | null;
}

/** A obra medida num mês: o dado do cadastro de medições, já em % de 0 a 100. */
export interface MeasuredConstruction {
  date: string;
  constructionPct: number | null;
}

/** O previsto acumulado num mês: 0 antes da janela de obra e o último ponto depois dela. */
export function plannedPctAt(curve: ConstructionCurve, month: string): number | null {
  if (curve.points.length === 0 || curve.total <= 0) return null;
  const upTo = curve.points.filter((p) => p.month <= month);
  return upTo.length === 0 ? 0 : upTo[upTo.length - 1].pct;
}

/**
 * A linha do tempo de um projeto: obra, marcos e financiamento. O financiamento é lido do fluxo,
 * não de cadastro: começa na primeira liberação e termina na última amortização, o desligamento.
 * Sem amortização lançada não há desligamento a mostrar: a última liberação diz quando o banco
 * parou de soltar dinheiro, não quando a dívida acabou. A janela ignora os meses vazios do fim da
 * planilha.
 */
export function projectTimeline(
  base: { projectId: string; name: string; stakePct: number; status: string },
  rows: readonly FlowRow[],
  referenceMonth: string,
  measurements: readonly MeasuredConstruction[] = [],
): ProjectTimeline {
  const curve = constructionCurve(rows, referenceMonth);
  const ordered = [...rows].sort((a, b) => a.month.localeCompare(b.month));

  const withMovement = ordered.filter(
    (r) =>
      abs(r.constructionCost) > 0 ||
      abs(r.land) > 0 ||
      abs(r.unitRevenue) > 0 ||
      abs(r.financingDrawdown) > 0,
  );
  const drawdowns = ordered.filter((r) => abs(r.financingDrawdown) > 0);
  const repayments = ordered.filter((r) => abs(r.financingRepayment) > 0);
  const financingStart = drawdowns[0]?.month ?? null;

  // O realizado: a última medição de cada mês, até o mês de referência. Medição sem % não conta.
  const measuredByMonth = new Map<string, number>();
  for (const m of [...measurements].sort((a, b) => a.date.localeCompare(b.date))) {
    const month = m.date.slice(0, 7);
    if (m.constructionPct === null || month > referenceMonth) continue;
    measuredByMonth.set(month, m.constructionPct);
  }
  const measuredCurve = [...measuredByMonth.entries()].map(([month, pct]) => ({ month, pct }));
  const lastMeasured = measuredCurve[measuredCurve.length - 1] ?? null;
  const plannedThen = lastMeasured ? plannedPctAt(curve, lastMeasured.month) : null;
  const windowed = curve.points.filter(
    (p) =>
      curve.start !== null && curve.end !== null && p.month >= curve.start && p.month <= curve.end,
  );
  const financingEnd =
    repayments[repayments.length - 1]?.month ?? drawdowns[drawdowns.length - 1]?.month ?? null;

  const first = (kind: MilestoneKind) =>
    curve.milestones.find((m) => m.kind === kind)?.month ?? null;

  return {
    ...base,
    start: withMovement[0]?.month ?? ordered[0]?.month ?? null,
    end: withMovement[withMovement.length - 1]?.month ?? ordered[ordered.length - 1]?.month ?? null,
    constructionStart: curve.start,
    constructionEnd: curve.end,
    constructionTotal: curve.total,
    constructionPctToday: curve.today?.pct ?? null,
    launch: first('launch'),
    delivery: first('delivery'),
    constructionEndMilestone: first('construction_end'),
    financingStart,
    financingEnd,
    financingMonths:
      financingStart && financingEnd ? (monthsBetween(financingStart, financingEnd) ?? 0) + 1 : 0,
    financingDrawn: ordered.reduce((acc, r) => acc + abs(r.financingDrawdown), 0),
    financingRepaid: ordered.reduce((acc, r) => acc + abs(r.financingRepayment), 0),
    payoffMonth: repayments[repayments.length - 1]?.month ?? null,
    drawdownEnd: drawdowns[drawdowns.length - 1]?.month ?? null,
    repaymentStart: repayments[0]?.month ?? null,
    plannedCurve: windowed.map((p) => ({ month: p.month, pct: p.pct })),
    measuredCurve,
    constructionPctMeasured: lastMeasured?.pct ?? null,
    constructionDeviation:
      lastMeasured && plannedThen !== null ? lastMeasured.pct - plannedThen : null,
  };
}
