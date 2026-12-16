import {
  BLOCK_KINDS,
  CATEGORY_KINDS,
  DEFAULT_FUND_DAYS,
  HORIZON_DAYS,
  PARTICIPATION_PCT,
  STEPS,
  type ConversionRule,
  type LiquidityKind,
  type PressureReason,
} from './policy';

/**
 * O motor de liquidez (pacote controle, `liquidez-helpers` e o trecho de risco de
 * `carteiras-helpers`). Puro. Uma escada só (decisão do usuário de 13/11/2026): cada ativo vira
 * caixa no seu prazo, e os degraus, o caixa de hoje e a cobertura de resgate são lidos dessa
 * curva. O risco e o pré-trade vão ler a mesma.
 */

export interface LiquidityLine {
  block: string;
  description: string;
  marketValue: number;
  maturity: string | null;
  /** A linha traz um `<compromisso>`: é uma compromissada. */
  hasRepo: boolean;
  instrumentId: string | null;
}

export interface InstrumentInfo {
  name: string;
  category: string;
}

export interface LiquidityProfile {
  dailyVolume: number | null;
  redemptionDays: number | null;
}

export interface LiquidityPosition {
  key: string;
  label: string;
  kind: LiquidityKind;
  marketValue: number;
  maturity: string | null;
  dailyVolume: number | null;
  redemptionDays: number | null;
}

/** A natureza da linha: o cadastro primeiro, o bloco do arquivo sem cadastro. */
export function liquidityKind(line: LiquidityLine, info: InstrumentInfo | null): LiquidityKind {
  if (line.hasRepo || /compromissad/i.test(line.description)) return 'compromissada';
  const byCategory = info ? CATEGORY_KINDS[info.category] : undefined;
  return byCategory ?? BLOCK_KINDS[line.block] ?? 'desconhecido';
}

export function toPositions(
  lines: LiquidityLine[],
  instruments: Map<string, InstrumentInfo>,
  profiles: Map<string, LiquidityProfile>,
): LiquidityPosition[] {
  return lines.map((line, index) => {
    const info = line.instrumentId ? (instruments.get(line.instrumentId) ?? null) : null;
    const profile = line.instrumentId ? profiles.get(line.instrumentId) : undefined;
    return {
      key: line.instrumentId ?? `linha:${index}`,
      label: info?.name ?? line.description,
      kind: liquidityKind(line, info),
      marketValue: line.marketValue,
      maturity: line.maturity,
      dailyVolume: profile?.dailyVolume ?? null,
      redemptionDays: profile?.redemptionDays ?? null,
    };
  });
}

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export interface Conversion {
  key: string;
  label: string;
  kind: LiquidityKind;
  value: number;
  rule: ConversionRule;
  /** O dia em que termina de virar caixa; nulo = ilíquido no horizonte. */
  day: number | null;
  /** Quanto fica ilíquido (o giro não deu conta até o horizonte). */
  illiquid: number;
}

export interface CurvePoint {
  day: number;
  /** Caixa acumulado até o dia, em R$. */
  cash: number;
  /** Em % dos ativos. */
  pctAssets: number;
}

export interface Step {
  days: number;
  value: number;
  pctNetAssets: number;
  pctAssets: number;
}

export interface LiquidityCurve {
  asOf: string;
  totalAssets: number;
  netAssets: number;
  points: CurvePoint[];
  steps: Step[];
  /** O caixa de hoje: o que já é caixa em D0 (caixa, compromissada, cota com resgate em D0). */
  cashToday: number;
  illiquid: { value: number; pctAssets: number; pctNetAssets: number };
  /** O primeiro dia em que tudo virou caixa; nulo quando sobra ilíquido. */
  fullLiquidityDay: number | null;
  /** Cotas que entraram pelo prazo padrão, sem giro nem prazo no cadastro. */
  assumedCount: number;
  conversions: Conversion[];
}

/**
 * Cada ativo vira caixa segundo a sua natureza: caixa e compromissada em D0, título público e
 * opção em D+1, ação em D+2, renda fixa e derivativo no vencimento, cota pelo giro diário (aos
 * poucos, no máximo o giro capturável por dia), pelo prazo de resgate ou, sem nada, pelo prazo
 * padrão, com aviso. Participação, imóvel e o que não tem classificação são ilíquidos. O que
 * não vira caixa até o horizonte fica registrado como ilíquido (regra 14). Os percentuais da
 * curva são sobre os ativos, não sobre o PL (regra 13).
 */
export function liquidationCurve(input: {
  positions: LiquidityPosition[];
  netAssets: number;
  asOf: string;
  horizonDays?: number;
  defaultFundDays?: number;
  participationPct?: number;
}): LiquidityCurve {
  const horizon = input.horizonDays ?? HORIZON_DAYS;
  const fundDays = input.defaultFundDays ?? DEFAULT_FUND_DAYS;
  const part = Math.max(0, Math.min(100, input.participationPct ?? PARTICIPATION_PCT)) / 100;
  const flow = new Map<number, number>();
  const conversions: Conversion[] = [];
  let illiquidTotal = 0;
  let assumedCount = 0;

  const at = (p: LiquidityPosition, rule: ConversionRule, day: number | null) => {
    if (day === null || day > horizon) {
      illiquidTotal += p.marketValue;
      conversions.push({ ...base(p), rule: 'iliquido', day: null, illiquid: p.marketValue });
      return;
    }
    const d = Math.max(0, Math.ceil(day));
    flow.set(d, (flow.get(d) ?? 0) + p.marketValue);
    conversions.push({ ...base(p), rule, day: d, illiquid: 0 });
  };
  const base = (p: LiquidityPosition) => ({
    key: p.key,
    label: p.label,
    kind: p.kind,
    value: p.marketValue,
  });

  /**
   * Vende a posição pelo giro diário: no máximo a parte do giro que o fundo consegue capturar por
   * dia, a partir do dia `firstDay`. Falso quando não há giro (a regra de cada natureza decide).
   */
  const sellByVolume = (p: LiquidityPosition, firstDay: number): boolean => {
    const capacity = (p.dailyVolume ?? 0) * part;
    if (capacity <= 0) return false;
    let remaining = p.marketValue;
    let last = 0;
    for (let d = firstDay; d <= horizon && remaining > 0.005; d += 1) {
      const take = Math.min(capacity, remaining);
      flow.set(d, (flow.get(d) ?? 0) + take);
      remaining -= take;
      last = d;
    }
    const left = remaining > 0.005 ? remaining : 0;
    illiquidTotal += left;
    conversions.push({
      ...base(p),
      rule: left > 0 ? 'iliquido' : 'giro',
      day: left > 0 ? null : last,
      illiquid: left,
    });
    return true;
  };

  for (const p of input.positions) {
    if (p.marketValue <= 0) continue;
    switch (p.kind) {
      case 'caixa':
      case 'compromissada':
        at(p, 'imediato', 0);
        break;
      case 'titulo_publico':
      case 'opcao':
        at(p, 'd1', 1);
        break;
      case 'acao':
        // Com giro conhecido, a posição grande se vende aos poucos (D+2 é a liquidação da
        // primeira venda); sem giro, entra inteira em D+2.
        if (!sellByVolume(p, 2)) at(p, 'd2', 2);
        break;
      case 'renda_fixa':
      case 'derivativo': {
        const days = p.maturity ? daysBetween(input.asOf, p.maturity) : null;
        at(p, 'vencimento', days !== null && days >= 0 ? days : null);
        break;
      }
      case 'cota': {
        if (sellByVolume(p, 1)) break;
        if (p.redemptionDays !== null) {
          at(p, 'prazo_de_resgate', p.redemptionDays);
        } else {
          assumedCount += 1;
          at(p, 'prazo_padrao', fundDays);
        }
        break;
      }
      case 'participacao':
      case 'imovel':
      case 'desconhecido':
        at(p, 'iliquido', null);
        break;
    }
  }

  const totalAssets = input.positions.reduce((s, p) => s + Math.max(0, p.marketValue), 0);
  const pctOf = (value: number, of: number) => (of > 0 ? (value / of) * 100 : 0);
  const days = [...new Set([0, ...flow.keys()])].sort((a, b) => a - b);
  const points: CurvePoint[] = [];
  let cash = 0;
  for (const d of days) {
    cash += flow.get(d) ?? 0;
    points.push({ day: d, cash, pctAssets: pctOf(cash, totalAssets) });
  }
  const cashUntil = (limit: number) =>
    days.filter((d) => d <= limit).reduce((s, d) => s + (flow.get(d) ?? 0), 0);
  const steps = STEPS.map((d) => {
    const value = cashUntil(d);
    return {
      days: d,
      value,
      pctNetAssets: pctOf(value, input.netAssets),
      pctAssets: pctOf(value, totalAssets),
    };
  });
  const full =
    illiquidTotal <= 0.005 && totalAssets > 0
      ? (points.find((p) => totalAssets - p.cash <= 0.005)?.day ?? null)
      : null;

  return {
    asOf: input.asOf,
    totalAssets,
    netAssets: input.netAssets,
    points,
    steps,
    cashToday: cashUntil(0),
    illiquid: {
      value: illiquidTotal,
      pctAssets: pctOf(illiquidTotal, totalAssets),
      pctNetAssets: pctOf(illiquidTotal, input.netAssets),
    },
    fullLiquidityDay: full,
    assumedCount,
    conversions: conversions.sort((a, b) => b.value - a.value),
  };
}

/** Quanto vira caixa até o dia `days`, inclusive. */
export function liquidWithin(curve: LiquidityCurve, days: number): number {
  let value = 0;
  for (const p of curve.points) if (p.day <= days) value = p.cash;
  return value;
}

/**
 * O maior cotista conhecido do fundo: as cotas de cada pessoa em cada subclasse (das movimentações
 * do Passivo) vezes a cota da carteira da subclasse, somadas por pessoa. O cadastro é completo
 * quando, em toda subclasse com carteira, as cotas lançadas cobrem ao menos 99,5% das da carteira.
 */
export function largestHolder(
  holdings: { personId: string; classId: string; quotas: number }[],
  classes: { classId: string; quotaValue: number; quotaCount: number }[],
): { amount: number; complete: boolean } | null {
  const byPerson = new Map<string, number>();
  const registered = new Map<string, number>();
  for (const h of holdings) {
    if (h.quotas <= 1e-9) continue;
    const cls = classes.find((c) => c.classId === h.classId);
    if (!cls) continue;
    byPerson.set(h.personId, (byPerson.get(h.personId) ?? 0) + h.quotas * cls.quotaValue);
    registered.set(h.classId, (registered.get(h.classId) ?? 0) + h.quotas);
  }
  if (byPerson.size === 0) return null;
  const complete = classes.every(
    (c) => c.quotaCount <= 0 || ((registered.get(c.classId) ?? 0) / c.quotaCount) * 100 >= 99.5,
  );
  return { amount: Math.max(...byPerson.values()), complete };
}

export type CoverageStatus = 'avaliada' | 'nao_se_aplica' | 'nao_avaliada';

export interface RedemptionCoverage {
  status: CoverageStatus;
  /** Por que não foi avaliada, ou o que vale para o fundo fechado. */
  note: string;
  /** O prazo de resgate em dias corridos (já convertido de dias úteis, quando é o caso). */
  horizonDays: number | null;
  stressPct: number;
  stressAmount: number;
  /** A fila prevista que liquida até o prazo de resgate. */
  queuedAmount: number;
  /**
   * O resgate total do maior cotista conhecido (Passivo), em R$; nulo sem cotista lançado. Com o
   * cadastro parcial, é um piso: pode haver cotista maior fora do cadastro.
   */
  largestHolder: { amount: number; complete: boolean } | null;
  /** O que define o exigido: o stress, a fila ou o maior cotista. */
  driver: 'stress' | 'fila' | 'maior_cotista';
  /** O maior entre a fila, o stress e o maior cotista (regra 4). */
  required: number;
  available: number;
  /** Liquidável ÷ exigido. */
  ratio: number | null;
  ok: boolean | null;
}

/**
 * A cobertura de resgate do fundo aberto: o que vira caixa até o prazo de resgate contra o
 * resgate exigido, que é o maior entre o stress (x% do PL), a fila prevista no mesmo prazo e o
 * resgate total do maior cotista conhecido (regra 4: pedir menos que o stress não deixa o fundo
 * mais seguro; o maior cotista vem do Passivo, pacote cotistas). O fundo fechado não tem
 * resgate; o fundo sem condomínio ou sem prazos não é avaliado, em vez de virar fechado em
 * silêncio (decisão do usuário).
 */
export function redemptionCoverage(input: {
  condominium: string | null;
  horizonDays: number | null;
  stressPct: number;
  queuedAmount: number;
  largestHolder?: { amount: number; complete: boolean } | null;
  curve: LiquidityCurve;
}): RedemptionCoverage {
  const stressAmount = (input.stressPct / 100) * Math.max(0, input.curve.netAssets);
  const largestHolder = input.largestHolder ?? null;
  const holderAmount = largestHolder?.amount ?? 0;
  const driver: RedemptionCoverage['driver'] =
    holderAmount > stressAmount && holderAmount > input.queuedAmount
      ? 'maior_cotista'
      : input.queuedAmount > stressAmount
        ? 'fila'
        : 'stress';
  const empty = {
    horizonDays: input.horizonDays,
    stressPct: input.stressPct,
    stressAmount,
    queuedAmount: input.queuedAmount,
    largestHolder,
    driver,
    required: 0,
    available: 0,
    ratio: null,
    ok: null,
  };
  if (input.condominium === null) {
    return {
      ...empty,
      status: 'nao_avaliada',
      note: 'O cadastro do fundo não diz se ele é aberto ou fechado.',
    };
  }
  if (input.condominium === 'fechado') {
    return {
      ...empty,
      status: 'nao_se_aplica',
      note: 'Fundo fechado: não há resgate. A curva é informativa.',
    };
  }
  if (input.horizonDays === null) {
    return {
      ...empty,
      status: 'nao_avaliada',
      note: 'Fundo aberto sem os prazos de cotização e de liquidação do resgate no cadastro.',
    };
  }
  const required = Math.max(stressAmount, input.queuedAmount, holderAmount);
  const available = liquidWithin(input.curve, input.horizonDays);
  const ratio = required > 0 ? available / required : null;
  const notes: Record<RedemptionCoverage['driver'], string> = {
    stress: `Resgate de ${input.stressPct}% do PL, liquidável até D+${input.horizonDays}.`,
    fila: `A fila prevista até D+${input.horizonDays} passa do stress de ${input.stressPct}% do PL.`,
    maior_cotista: `O resgate total do maior cotista${largestHolder?.complete ? '' : ' conhecido'} passa do stress de ${input.stressPct}% do PL e da fila.`,
  };
  return {
    ...empty,
    status: 'avaliada',
    note: notes[driver],
    required,
    available,
    ratio,
    ok: ratio === null ? true : ratio >= 1,
  };
}

/**
 * O fundo está sob pressão? O sistema anterior não tinha critério (pergunta 15); este é o
 * proposto, a confirmar: a cobertura avaliada não paga o resgate exigido, a fila leva o caixa
 * abaixo de zero, ou o pior saldo fica abaixo do mínimo da política.
 */
export function pressureReasons(input: {
  coverage: RedemptionCoverage;
  ruptureDate: string | null;
  cashLimit: number | null;
}): PressureReason[] {
  const reasons: PressureReason[] = [];
  if (input.coverage.status === 'avaliada' && input.coverage.ok === false) {
    reasons.push('cobertura_insuficiente');
  }
  if (input.ruptureDate !== null) reasons.push('ruptura_do_caixa');
  if (input.cashLimit !== null && input.cashLimit < 0) reasons.push('abaixo_da_politica');
  return reasons;
}
