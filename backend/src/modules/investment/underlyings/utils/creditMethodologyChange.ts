import type { CreditConfiguration } from './creditMethodology';

/**
 * A proposta de uma versão nova da metodologia de crédito: os parâmetros que o analista pode
 * mexer (cobertura mínima, elegibilidade, arrasto por veículo e o percentual de cada faixa da
 * régua de provisão) aplicados sobre a versão vigente, e a lista do que mudou para o segundo olho
 * ler. Pesos, pilares, curvas e tetos mudam por revisão da metodologia, não por este caminho.
 * Funções puras: quem valida o resultado (`creditConfigurationSchema`) e grava é o service.
 */

export interface MethodologyPatch {
  minimumCoverage?: number;
  maxDaysPastDue?: number;
  maxLtv?: number;
  contagionByVehicle?: boolean;
  /** Id da faixa da régua → percentual novo. */
  pddPcts?: Record<string, number>;
}

export type PatchResult =
  { ok: true; configuration: CreditConfiguration } | { ok: false; message: string };

/** Aplica o patch a uma cópia da configuração vigente. */
export function applyMethodologyPatch(
  current: CreditConfiguration,
  patch: MethodologyPatch,
): PatchResult {
  const next: CreditConfiguration = structuredClone(current);
  if (patch.minimumCoverage !== undefined) next.methodology.minimumCoverage = patch.minimumCoverage;
  if (patch.maxDaysPastDue !== undefined) {
    next.methodology.eligibility.maxDaysPastDue = patch.maxDaysPastDue;
  }
  if (patch.maxLtv !== undefined) next.methodology.eligibility.maxLtv = patch.maxLtv;
  if (patch.contagionByVehicle !== undefined) next.contagionByVehicle = patch.contagionByVehicle;
  for (const [id, pct] of Object.entries(patch.pddPcts ?? {})) {
    const band = next.pddScale.find((b) => b.id === id);
    if (!band) return { ok: false, message: `A faixa "${id}" não existe na régua de provisão.` };
    band.pct = pct;
  }
  return { ok: true, configuration: next };
}

const pctText = (value: number) => `${String(value).replace('.', ',')}%`;

/** O que mudou entre duas versões, nos parâmetros que este caminho altera, em frases curtas. */
export function describeMethodologyChanges(
  before: CreditConfiguration,
  after: CreditConfiguration,
): string[] {
  const changes: string[] = [];
  const b = before.methodology;
  const a = after.methodology;
  if (b.minimumCoverage !== a.minimumCoverage) {
    changes.push(
      `Cobertura mínima do rating: ${pctText(b.minimumCoverage * 100)} → ${pctText(a.minimumCoverage * 100)}`,
    );
  }
  if (b.eligibility.maxDaysPastDue !== a.eligibility.maxDaysPastDue) {
    changes.push(
      `Atraso máximo para elegibilidade: ${b.eligibility.maxDaysPastDue} → ${a.eligibility.maxDaysPastDue} dias`,
    );
  }
  if (b.eligibility.maxLtv !== a.eligibility.maxLtv) {
    changes.push(
      `LTV máximo para elegibilidade: ${pctText(b.eligibility.maxLtv)} → ${pctText(a.eligibility.maxLtv)}`,
    );
  }
  if (before.contagionByVehicle !== after.contagionByVehicle) {
    changes.push(
      `Arrasto do atraso: ${before.contagionByVehicle ? 'dentro do veículo' : 'na carteira inteira'} → ${after.contagionByVehicle ? 'dentro do veículo' : 'na carteira inteira'}`,
    );
  }
  for (const band of after.pddScale) {
    const old = before.pddScale.find((x) => x.id === band.id);
    if (old && old.pct !== band.pct) {
      changes.push(`Provisão da faixa ${band.label}: ${pctText(old.pct)} → ${pctText(band.pct)}`);
    }
  }
  return changes;
}
