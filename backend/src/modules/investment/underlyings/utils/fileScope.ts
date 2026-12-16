import type { ManagerScope } from '@shared/domain/managerScope';
import { fundAllowed } from '@shared/domain/managerScope';

import type { KnownCredit, ServicerPlan } from './servicerIngestion';

/**
 * Escopo por gestora nos arquivos da servicer e de pagamentos (ADR 0006, adendo de 16/12/2026). O
 * lote não tem fundo, mas cada linha tem um veículo, e o veículo tem (ou não) um fundo. Quem não vê
 * todas as gestoras só envia, prévia ou reprocessa um arquivo cujos efeitos caem todos em fundos da
 * sua gestora: o arquivo da servicer lista a carteira inteira, então as CCIs que ele deixa de
 * trazer (`ausentes`) também contam. Funções puras.
 */

export const FILE_OUT_OF_SCOPE_MESSAGE =
  'Este arquivo mexe em CCIs ou veículos de uma gestora de que você não faz parte (ou ainda sem fundo no cadastro). Só quem vê todas as gestoras o envia.';

/** O fundo de cada veículo, pelo nome em minúsculas; nulo quando o veículo não tem fundo. */
export type VehicleFundIndex = ReadonlyMap<string, string | null>;

export function vehicleFundIndex(
  vehicles: Iterable<{ name: string; fundId: string | null }>,
): VehicleFundIndex {
  return new Map([...vehicles].map((v) => [v.name.toLowerCase(), v.fundId]));
}

/** O veículo que vale para a CCI que o arquivo deixou de trazer: a correção do analista, ou o último fato. */
function currentVehicleOf(credit: KnownCredit): string | null {
  const corrected = credit.corrections.find((c) => c.field === 'vehicle');
  if (corrected) return String(corrected.value);
  return credit.facts[0]?.vehicle ?? null;
}

/** Nome de veículo → fundo. Veículo que o sistema não conhece (ou sem nome) não tem fundo: nulo. */
function fundOfVehicle(name: string | null, index: VehicleFundIndex): string | null {
  if (!name) return null;
  return index.get(name.toLowerCase()) ?? null;
}

/**
 * Os fundos que o plano da servicer toca, um por efeito (nulo = sem fundo conhecido): as CCIs do
 * arquivo (fato novo), as linhas sem cadastro, as CCIs ausentes do arquivo (ganham pendência) e os
 * veículos novos (nascem sem fundo).
 */
export function servicerPlanFunds(plan: ServicerPlan, index: VehicleFundIndex): (string | null)[] {
  return [
    ...plan.items.map((item) => fundOfVehicle(item.fact.vehicle, index)),
    ...plan.unmatched.map((row) => fundOfVehicle(row.vehicle, index)),
    ...plan.absent.map((credit) => fundOfVehicle(currentVehicleOf(credit), index)),
    ...plan.newVehicles.map(() => null),
  ];
}

/**
 * Os fundos que o arquivo de pagamentos toca: um por veículo conhecido. O veículo que o cadastro
 * não conhece não é gravado (a ingestão o deixa de fora), então não conta.
 */
export function paymentsFunds(
  facts: readonly { vehicle: string }[],
  index: VehicleFundIndex,
): (string | null)[] {
  const known = [...new Set(facts.map((f) => f.vehicle.toLowerCase()))].filter((v) => index.has(v));
  return known.map((v) => index.get(v) ?? null);
}

/** Algum efeito cai fora do escopo? `allowed` vem de `fundIdsInScope` (nulo = todas as gestoras). */
export function touchesOutOfScope(
  funds: readonly (string | null)[],
  allowed: ReadonlySet<string> | null,
): boolean {
  return funds.some((fundId) => !fundAllowed(allowed, fundId));
}

/**
 * O histórico de lotes: o lote é da casa inteira, então quem não vê todas as gestoras só enxerga o
 * que ele mesmo enviou (e que, por passar na conferência acima, só tem efeitos no escopo dele).
 */
export function batchesInScope<T extends { importedBy: string | null }>(
  batches: readonly T[],
  scope: ManagerScope | undefined,
): T[] {
  if (!scope || scope.all) return [...batches];
  return batches.filter((batch) => batch.importedBy === scope.userId);
}
