import defaults from './defaultMethodology.json';

/**
 * A metodologia de rating e provisão das CCIs (pacote gestao-de-ccis, seções 1.2 e 1.3).
 *
 * É DADO, não constante: cada versão guarda tudo que muda o resultado (pilares, pesos, bandas,
 * spreads, curvas de nota, tetos, elegibilidade, mínimo de cobertura e a régua de provisão), para
 * que pesos de uma época com bandas de outra nunca produzam um rating que não existiu. O que o
 * sistema anterior deixava fixo no código (as curvas, os tetos, o corte de elegibilidade) é
 * parâmetro daqui. O padrão de fábrica sai do painel de origem (`defaultMethodology.json`,
 * extraído do arquivo do pacote sem redigitar número) e é a versão 1.0.
 */

export type CriterionType = 'ltv' | 'dscr' | 'days_past_due' | 'qualitative';

/** Uma âncora qualitativa: a nota e a situação que a justifica. */
export interface CriterionLevel {
  score: number;
  description: string;
}

export interface Criterion {
  id: string;
  name: string;
  weight: number;
  type: CriterionType;
  description?: string;
  levels?: CriterionLevel[];
}

export interface Pillar {
  id: string;
  name: string;
  weight: number;
  criteria: Criterion[];
}

export interface RatingBand {
  /** A nota mínima da banda. As bandas vão da melhor para a pior. */
  min: number;
  rating: string;
  label: string;
  grade: string;
}

/** Âncoras `[x, nota]` de uma curva: interpola linearmente e achata fora das pontas. */
export type Curve = [number, number][];

export type CeilingMetric = 'days_past_due' | 'ltv' | 'dscr' | 'in_recovery' | 'declared_default';
export type CeilingOperator = 'gte' | 'gt' | 'lt' | 'true';

/**
 * Um teto: situação que limita o rating por cima, qualquer que seja a nota. Dentro de um mesmo
 * `group` vale só a primeira regra que se aplica (a lista vai da mais severa à menos), de modo que
 * 200 dias de atraso registram o teto de 180 e não também o de 90. `forced` não é teto, é o rating
 * imposto (default declarado).
 */
export interface CeilingRule {
  group: string;
  metric: CeilingMetric;
  operator: CeilingOperator;
  value?: number;
  rating: string;
  reason: string;
  forced?: boolean;
}

/** Elegibilidade do ativo para o fundo; a decisão do analista prevalece, explícita. */
export interface EligibilityRule {
  maxDaysPastDue: number;
  maxLtv: number;
}

export interface CreditMethodology {
  version: string;
  updatedOn: string;
  pillars: Pillar[];
  bands: RatingBand[];
  /** Spread em bps por rating; nulo é "sem taxa indicativa" (D: não se precifica o inadimplente). */
  spreads: Record<string, number | null>;
  curves: { ltv: Curve; dscr: Curve; daysPastDue: Curve };
  ceilings: CeilingRule[];
  eligibility: EligibilityRule;
  /**
   * Cobertura mínima para o rating deixar de ser "preliminar" (decisão de 24/11/2026). A cobertura
   * é a parte do peso total que tinha nota; abaixo do mínimo o rating aparece, mas marcado.
   */
  minimumCoverage: number;
}

/**
 * Uma faixa da régua de provisão. `min` nulo é "sem piso" (a perda esperada, com atraso ≤ 0) e
 * `max` nulo é "sem teto" (acima de 360 dias). A curva é irregular de propósito (salta de 62,25%
 * para 94,96% entre 240 e 270 dias): foi calibrada, não interpolada.
 */
export interface PddBand {
  id: string;
  min: number | null;
  max: number | null;
  label: string;
  short: string;
  pct: number;
}

/** A régua de um veículo: zera a provisão ou troca o percentual de faixas. */
export interface VehicleScale {
  /** A provisão do veículo é apurada fora deste modelo (HIGH REALTY). Não é isenção de risco. */
  noProvision?: boolean;
  /** Id da faixa → percentual que substitui o padrão. */
  pcts?: Record<string, number>;
}

/**
 * Tudo que vale numa execução. `contagionByVehicle` decide se o pior atraso de um devedor contamina
 * as outras CCIs dele dentro do mesmo veículo (verdadeiro, como no sistema anterior) ou na carteira
 * inteira.
 */
export interface CreditConfiguration {
  methodology: CreditMethodology;
  pddScale: PddBand[];
  contagionByVehicle: boolean;
  vehicleScales: Record<string, VehicleScale>;
}

/** O que o `rating.ts` do painel tinha fixo no código, agora parâmetro da metodologia. */
const DEFAULT_CURVES: CreditMethodology['curves'] = {
  // LTV (%): de 0 a 40% quase não muda a nota, de 60 a 80% despenca.
  ltv: [
    [0, 100],
    [40, 92],
    [50, 86],
    [60, 74],
    [70, 60],
    [80, 44],
    [90, 28],
    [100, 14],
    [130, 0],
  ],
  dscr: [
    [0.7, 0],
    [0.9, 10],
    [1.0, 25],
    [1.05, 40],
    [1.15, 58],
    [1.25, 72],
    [1.35, 82],
    [1.5, 92],
    [2.0, 100],
  ],
  daysPastDue: [
    [0, 100],
    [5, 88],
    [15, 68],
    [30, 45],
    [60, 25],
    [90, 8],
    [180, 0],
  ],
};

const DEFAULT_CEILINGS: CeilingRule[] = [
  {
    group: 'default',
    metric: 'declared_default',
    operator: 'true',
    rating: 'D',
    reason: 'Default declarado — nota forçada para D',
    forced: true,
  },
  {
    group: 'days',
    metric: 'days_past_due',
    operator: 'gte',
    value: 180,
    rating: 'CC',
    reason: 'Atraso ≥ 180 dias',
  },
  {
    group: 'days',
    metric: 'days_past_due',
    operator: 'gte',
    value: 90,
    rating: 'CCC',
    reason: 'Atraso ≥ 90 dias',
  },
  {
    group: 'recovery',
    metric: 'in_recovery',
    operator: 'true',
    rating: 'CC',
    reason: 'Devedor em recuperação judicial/extrajudicial',
  },
  {
    group: 'ltv',
    metric: 'ltv',
    operator: 'gt',
    value: 100,
    rating: 'BB+',
    reason: 'LTV acima de 100% (subcolateralização)',
  },
  {
    group: 'dscr',
    metric: 'dscr',
    operator: 'lt',
    value: 0.9,
    rating: 'B+',
    reason: 'DSCR abaixo de 0,9x',
  },
  {
    group: 'dscr',
    metric: 'dscr',
    operator: 'lt',
    value: 1.0,
    rating: 'BB+',
    reason: 'DSCR abaixo de 1,0x',
  },
];

/**
 * O mínimo de cobertura para o rating deixar de ser preliminar. A nota do sistema anterior só via
 * LTV e dias de atraso (60% do peso), e mesmo assim AAA e AA+ saíam publicados. 80% é o padrão
 * proposto em 24/11/2026; o comitê pode mudá-lo numa versão nova.
 */
export const DEFAULT_MINIMUM_COVERAGE = 0.8;

export const DEFAULT_METHODOLOGY: CreditMethodology = {
  version: defaults.version,
  updatedOn: defaults.updatedOn,
  pillars: defaults.pillars as Pillar[],
  bands: defaults.bands as RatingBand[],
  spreads: defaults.spreads as Record<string, number | null>,
  curves: DEFAULT_CURVES,
  ceilings: DEFAULT_CEILINGS,
  eligibility: { maxDaysPastDue: 90, maxLtv: 100 },
  minimumCoverage: DEFAULT_MINIMUM_COVERAGE,
};

/** A régua de fábrica: 15 faixas, extraída do painel de origem. */
export const DEFAULT_PDD_SCALE: PddBand[] = defaults.pddScale as PddBand[];

/** O que o sistema anterior tinha em uso: o padrão de fábrica e a régua de HIGH REALTY sem PDD. */
export const DEFAULT_CONFIGURATION: CreditConfiguration = {
  methodology: DEFAULT_METHODOLOGY,
  pddScale: DEFAULT_PDD_SCALE,
  contagionByVehicle: true,
  vehicleScales: {},
};
