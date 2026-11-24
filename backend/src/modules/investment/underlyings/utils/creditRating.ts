import type { CeilingRule, CreditMethodology, Curve, RatingBand } from './creditMethodology';
import type { CeilingReason, CreditExposure, PillarScore, RatingResult } from './creditTypes';

/**
 * Motor de rating das CCIs: cálculo puro (pacote gestao-de-ccis, seção 1.2), portado do painel de
 * origem preservando as curvas e os tetos, que agora são parâmetros da metodologia. Três decisões
 * que não são óbvias estão comentadas onde acontecem: como um critério sem nota afeta o resultado,
 * por que o teto é teto e não desconto, e por que o rating do comitê não apaga o calculado.
 *
 * Versão do motor: `1.0.0`. Nenhuma função lê o relógio.
 */

export const CREDIT_RATING_ENGINE_VERSION = '1.0.0';

/**
 * Interpola linearmente entre âncoras, achatando fora das pontas. As curvas não são lineares de
 * propósito: LTV de 0 a 40% quase não muda a nota, de 60 a 80% despenca.
 */
export function interp(x: number, points: Curve): number {
  if (x <= points[0][0]) return points[0][1];
  const last = points[points.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (x <= x2) return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  return last[1];
}

/** Sem dado a nota é nula, nunca zero: zero é a pior nota, e ausência de dado é outra coisa. */
const scoreOf = (value: number | null, curve: Curve): number | null =>
  value === null ? null : interp(value, curve);

export const scoreLtv = (ltv: number | null, m: CreditMethodology) => scoreOf(ltv, m.curves.ltv);
export const scoreDscr = (dscr: number | null, m: CreditMethodology) =>
  scoreOf(dscr, m.curves.dscr);
export const scoreDays = (days: number | null, m: CreditMethodology) =>
  scoreOf(days, m.curves.daysPastDue);

/**
 * O LTV, em %: saldo devedor sobre a garantia total (o laudo mais o colateral retido). É a única
 * definição de LTV do sistema, usada pelo rating, pela elegibilidade e pelos indicadores (o
 * anterior tinha três que davam o mesmo resultado só porque o colateral retido está zerado).
 * Sem garantia não há LTV.
 */
export function ltvOf(
  exposure: Pick<CreditExposure, 'balance' | 'collateralValue' | 'retainedCollateral'>,
): number | null {
  if (exposure.balance === null) return null;
  const collateral = (exposure.collateralValue ?? 0) + (exposure.retainedCollateral ?? 0);
  if (collateral <= 0) return null;
  return (exposure.balance / collateral) * 100;
}

/** Nota de um critério: automática nos quantitativos, âncora nos qualitativos. */
function criterionScore(
  exposure: CreditExposure,
  criterion: { id: string; type: string },
  methodology: CreditMethodology,
): number | null {
  switch (criterion.type) {
    case 'ltv':
      return scoreLtv(ltvOf(exposure), methodology);
    case 'dscr':
      return scoreDscr(exposure.dscr, methodology);
    case 'days_past_due':
      return scoreDays(exposure.daysPastDue, methodology);
    default:
      return exposure.qualitative[criterion.id]?.score ?? null;
  }
}

/**
 * Nota composta 0–100. Critério sem nota NÃO conta como zero: ele sai da conta, e o peso é
 * redistribuído entre os que têm nota. Zerar puniria a CCI por falta de informação, que é coisa
 * diferente de risco. A `coverage` diz quanto do peso total foi avaliado: uma nota com 30% de
 * cobertura merece menos confiança do que a mesma nota com 100%. Um pilar "tem nota" se ao menos
 * um critério dele tem (o LTV sozinho cobre o pilar de colateral inteiro).
 */
export function compose(
  exposure: CreditExposure,
  methodology: CreditMethodology,
): { score: number | null; coverage: number; pillars: PillarScore[] } {
  const pillars: PillarScore[] = [];
  let weighted = 0;
  let scoredWeight = 0;

  for (const pillar of methodology.pillars) {
    const criteria = pillar.criteria.map((c) => ({
      id: c.id,
      name: c.name,
      weight: c.weight,
      score: criterionScore(exposure, c, methodology),
    }));
    const scored = criteria.filter((c) => c.score !== null);
    const innerWeight = scored.reduce((sum, c) => sum + c.weight, 0);
    const pillarScore =
      innerWeight > 0
        ? scored.reduce((sum, c) => sum + (c.score as number) * c.weight, 0) / innerWeight
        : null;
    if (pillarScore !== null) {
      weighted += pillarScore * pillar.weight;
      scoredWeight += pillar.weight;
    }
    pillars.push({
      id: pillar.id,
      name: pillar.name,
      weight: pillar.weight,
      score: pillarScore,
      criteria,
    });
  }

  const totalWeight = methodology.pillars.reduce((sum, p) => sum + p.weight, 0) || 1;
  return {
    score: scoredWeight > 0 ? weighted / scoredWeight : null,
    coverage: scoredWeight / totalWeight,
    pillars,
  };
}

export function bandOf(score: number, methodology: CreditMethodology): RatingBand {
  for (const band of methodology.bands) if (score >= band.min) return band;
  return methodology.bands[methodology.bands.length - 1];
}

/**
 * A posição na escala, em que MAIOR é melhor. As bandas vão da melhor para a pior (AAA primeiro),
 * então o índice cru diz o contrário do que se espera, e inverter aqui evita o erro: comparar sem
 * inverter faz o teto escolher o rating mais ALTO entre os candidatos, o oposto de limitar.
 */
const position = (rating: string, methodology: CreditMethodology): number => {
  const index = methodology.bands.findIndex((b) => b.rating === rating);
  return index < 0 ? -1 : methodology.bands.length - 1 - index;
};

function applies(rule: CeilingRule, exposure: CreditExposure, ltv: number | null): boolean {
  switch (rule.metric) {
    case 'declared_default':
      return exposure.declaredDefault;
    case 'in_recovery':
      return exposure.inRecovery;
    case 'days_past_due':
      return (
        exposure.daysPastDue !== null && compare(exposure.daysPastDue, rule.operator, rule.value)
      );
    case 'ltv':
      return ltv !== null && compare(ltv, rule.operator, rule.value);
    case 'dscr':
      return exposure.dscr !== null && compare(exposure.dscr, rule.operator, rule.value);
  }
}

const compare = (x: number, operator: CeilingRule['operator'], value = 0): boolean =>
  operator === 'gte'
    ? x >= value
    : operator === 'gt'
      ? x > value
      : operator === 'lt'
        ? x < value
        : false;

/**
 * Os tetos: situações que limitam o rating por cima, qualquer que seja a nota. São TETO e não
 * desconto: uma CCI com 120 dias de atraso não pode ser A- por mais que o colateral compense. A
 * nota continua existindo e visível; o que muda é o rating publicado, e o motivo fica registrado.
 * Entre vários tetos vale o mais severo, e dentro de um grupo vale só a primeira regra que se aplica.
 */
export function evaluateCeilings(
  exposure: CreditExposure,
  methodology: CreditMethodology,
): { ceiling: string | null; forced: string | null; reasons: CeilingReason[] } {
  const reasons: CeilingReason[] = [];
  const matchedGroups = new Set<string>();
  const ltv = ltvOf(exposure);
  let ceiling: string | null = null;
  let forced: string | null = null;

  for (const rule of methodology.ceilings) {
    if (matchedGroups.has(rule.group) || !applies(rule, exposure, ltv)) continue;
    matchedGroups.add(rule.group);
    reasons.push({ rating: rule.rating, reason: rule.reason });
    if (rule.forced) {
      forced = rule.rating;
    } else if (
      ceiling === null ||
      position(rule.rating, methodology) < position(ceiling, methodology)
    ) {
      ceiling = rule.rating;
    }
  }
  return { ceiling, forced, reasons };
}

/**
 * O rating da CCI. O do comitê prevalece na exibição, mas não apaga o calculado: os dois ficam no
 * retorno, porque sobrescrever em silêncio esconderia justamente a divergência entre o que o modelo
 * diz e o que o comitê decidiu. O rating é "preliminar" quando a cobertura fica abaixo do mínimo da
 * metodologia e não há decisão do comitê.
 */
export function assessCredit(
  exposure: CreditExposure,
  methodology: CreditMethodology,
): RatingResult {
  const { score, coverage, pillars } = compose(exposure, methodology);
  const band = score === null ? null : bandOf(score, methodology);
  const { ceiling, forced, reasons } = evaluateCeilings(exposure, methodology);

  let rating: string | null = band?.rating ?? null;
  // O teto só limita por cima: nunca melhora um rating que já é pior do que ele.
  if (
    ceiling !== null &&
    rating !== null &&
    position(ceiling, methodology) < position(rating, methodology)
  ) {
    rating = ceiling;
  }
  if (ceiling !== null && rating === null) rating = ceiling;
  if (forced !== null) rating = forced;

  const finalBand = rating ? (methodology.bands.find((b) => b.rating === rating) ?? null) : null;
  const manual = exposure.manualRating || null;
  const published = manual ?? rating;

  return {
    score,
    band,
    rating,
    grade: finalBand?.grade ?? null,
    coverage,
    preliminary: manual === null && rating !== null && coverage < methodology.minimumCoverage,
    pillars,
    ceilings: reasons,
    declaredDefault: exposure.declaredDefault,
    manual,
    published,
    spreadBps: published ? (methodology.spreads[published] ?? null) : null,
  };
}

/** A taxa indicativa: NTN-B de referência mais o spread do rating, em % a.a. */
export function indicativeRate(spreadBps: number | null, ntnb: number | null): number | null {
  if (spreadBps === null || ntnb === null) return null;
  return ntnb + spreadBps / 100;
}
