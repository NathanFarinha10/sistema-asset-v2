import type { CreditConfiguration } from './creditMethodology';
import type { CreditExposure } from './creditTypes';

/**
 * As decisões de análise de uma CCI: o que a servicer não manda e o analista decide (DSCR, nota
 * qualitativa por critério, rating do comitê, elegibilidade manual, default declarado, em
 * recuperação). Funções puras: validam um valor contra a metodologia e dobram as decisões vigentes
 * na exposição que o motor lê. Quem grava e quem aprova é o service.
 */

export const CREDIT_ANALYSIS_KINDS = [
  'dscr',
  'qualitative',
  'committee_rating',
  'manual_eligibility',
  'declared_default',
  'in_recovery',
] as const;
export type CreditAnalysisKind = (typeof CREDIT_ANALYSIS_KINDS)[number];

export const ANALYSIS_KIND_LABELS: Record<CreditAnalysisKind, string> = {
  dscr: 'DSCR',
  qualitative: 'Nota qualitativa',
  committee_rating: 'Rating do comitê',
  manual_eligibility: 'Elegibilidade manual',
  declared_default: 'Default declarado',
  in_recovery: 'Em recuperação',
};

/**
 * As decisões que mudam o que se publica (rating, elegibilidade, default e recuperação) pedem o
 * segundo olho: quem decide não aprova a própria decisão. DSCR e nota qualitativa são insumo do
 * analista, entram direto e ficam com autor, data e motivo.
 */
export const APPROVAL_REQUIRED_KINDS: readonly CreditAnalysisKind[] = [
  'committee_rating',
  'manual_eligibility',
  'declared_default',
  'in_recovery',
];

export const needsApproval = (kind: CreditAnalysisKind): boolean =>
  APPROVAL_REQUIRED_KINDS.includes(kind);

export interface AnalysisEntry {
  kind: string;
  key: string;
  value: unknown;
  cleared: boolean;
}

export type AnalysisValue =
  number | string | boolean | { score: number; justification?: string } | null;

export type Validation = { ok: true; value: AnalysisValue } | { ok: false; message: string };

const fail = (message: string): Validation => ({ ok: false, message });

/** O critério qualitativo da metodologia, pelo id. */
function qualitativeCriterion(config: CreditConfiguration, key: string) {
  for (const pillar of config.methodology.pillars) {
    const criterion = pillar.criteria.find((c) => c.id === key && c.type === 'qualitative');
    if (criterion) return criterion;
  }
  return null;
}

/** Os critérios qualitativos da metodologia, na ordem dos pilares (para a tela montar o formulário). */
export function qualitativeCriteria(config: CreditConfiguration) {
  return config.methodology.pillars.flatMap((pillar) =>
    pillar.criteria
      .filter((criterion) => criterion.type === 'qualitative')
      .map((criterion) => ({ pillar: pillar.name, criterion })),
  );
}

/**
 * Confere o valor de uma decisão contra a metodologia vigente. Limpar (`null`) é sempre válido: o
 * motor volta a tratar o insumo como ausente (o critério sem nota baixa a cobertura, e o rating
 * aparece como preliminar).
 */
export function validateAnalysis(
  kind: CreditAnalysisKind,
  key: string,
  value: unknown,
  config: CreditConfiguration,
): Validation {
  if (value === null) return { ok: true, value: null };
  switch (kind) {
    case 'dscr': {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 50) {
        return fail('O DSCR é um número entre 0 e 50 (por exemplo, 1,35).');
      }
      return { ok: true, value };
    }
    case 'qualitative': {
      const criterion = qualitativeCriterion(config, key);
      if (!criterion) {
        return fail('Esse critério não é qualitativo na metodologia vigente.');
      }
      const input = value as { score?: unknown; justification?: unknown };
      const score = input && typeof input === 'object' ? input.score : undefined;
      if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
        return fail('A nota do critério é um número de 0 a 100.');
      }
      const levels = criterion.levels ?? [];
      if (levels.length > 0 && !levels.some((level) => level.score === score)) {
        return fail(
          `A nota de "${criterion.name}" é uma das âncoras: ${levels.map((l) => l.score).join(', ')}.`,
        );
      }
      const justification =
        typeof input.justification === 'string' && input.justification.trim()
          ? input.justification.trim()
          : undefined;
      return { ok: true, value: { score, ...(justification ? { justification } : {}) } };
    }
    case 'committee_rating': {
      const rating = typeof value === 'string' ? value.trim().toUpperCase() : '';
      const known = config.methodology.bands.some((band) => band.rating.toUpperCase() === rating);
      if (!known) {
        return fail(
          `Rating fora da escala da metodologia (${config.methodology.bands.map((b) => b.rating).join(', ')}).`,
        );
      }
      const exact = config.methodology.bands.find((b) => b.rating.toUpperCase() === rating);
      return { ok: true, value: exact?.rating ?? rating };
    }
    case 'manual_eligibility':
    case 'declared_default':
    case 'in_recovery':
      return typeof value === 'boolean' ? { ok: true, value } : fail('A decisão é sim ou não.');
  }
}

export interface FoldedAnalysis {
  dscr: number | null;
  qualitative: CreditExposure['qualitative'];
  declaredDefault: boolean;
  inRecovery: boolean;
  manualRating: string | null;
  manualEligible: boolean | null;
}

/** As decisões vigentes (uma por tipo e chave; a limpa vale como ausente) na forma que o motor lê. */
export function foldAnalysis(entries: readonly AnalysisEntry[]): FoldedAnalysis {
  const folded: FoldedAnalysis = {
    dscr: null,
    qualitative: {},
    declaredDefault: false,
    inRecovery: false,
    manualRating: null,
    manualEligible: null,
  };
  for (const entry of entries) {
    if (entry.cleared) continue;
    switch (entry.kind) {
      case 'dscr':
        if (typeof entry.value === 'number') folded.dscr = entry.value;
        break;
      case 'qualitative': {
        const value = entry.value as { score?: unknown; justification?: unknown } | null;
        if (entry.key && value && typeof value.score === 'number') {
          folded.qualitative[entry.key] = {
            score: value.score,
            ...(typeof value.justification === 'string'
              ? { justification: value.justification }
              : {}),
          };
        }
        break;
      }
      case 'committee_rating':
        if (typeof entry.value === 'string') folded.manualRating = entry.value;
        break;
      case 'manual_eligibility':
        if (typeof entry.value === 'boolean') folded.manualEligible = entry.value;
        break;
      case 'declared_default':
        folded.declaredDefault = entry.value === true;
        break;
      case 'in_recovery':
        folded.inRecovery = entry.value === true;
        break;
    }
  }
  return folded;
}

/** A chave que identifica uma decisão aberta: tipo e critério. */
export const analysisKey = (kind: string, key: string) => `${kind}:${key}`;

/** O texto curto de uma decisão para a lista de pedidos e o histórico. */
export function describeAnalysis(
  kind: CreditAnalysisKind,
  key: string,
  value: AnalysisValue,
  criterionName?: string,
): string {
  const label = ANALYSIS_KIND_LABELS[kind];
  if (value === null) return `${label}${criterionName ? ` (${criterionName})` : ''}: limpar`;
  switch (kind) {
    case 'dscr':
      return `${label}: ${String(value).replace('.', ',')}`;
    case 'qualitative':
      return `${label} de ${criterionName ?? key}: ${(value as { score: number }).score}`;
    case 'committee_rating':
      return `${label}: ${String(value)}`;
    default:
      return `${label}: ${value === true ? 'sim' : 'não'}`;
  }
}
