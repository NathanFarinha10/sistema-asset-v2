/**
 * Conferência da taxa cadastrada contra a provisão do administrador (pacote
 * taxas-provisoes-extrato, achados 1 a 4 e armadilha 4). No sistema anterior essa conferência não
 * existia; foi feita à parte e mostrou que o cadastro estava errado em dois de três fundos.
 *
 * A taxa implícita de uma provisão é a taxa anual que, aplicada ao PL do dia anterior em cada dia
 * apropriado, daria o valor provisionado:
 *
 *   implícita % a.a. = provisão ÷ Σ(PL do dia anterior × dias apropriados ÷ base) × 100
 *
 * O significado do código de provisão muda por administrador e não há tabela de categoria
 * (decisão pendente do pacote). Por isso a conferência mostra a taxa implícita de cada código de
 * débito, sem dizer a que taxa ele corresponde; quem decide é a pessoa que olha, ao lado da taxa
 * cadastrada.
 */

import type { DayCountBase, DayFee } from '@shared/domain/feeEngine';

export const FEE_CONFERENCE_VERSION = '1.0.0';

export interface ProvisionToCheck {
  code: string | null;
  /** O valor provisionado (soma das linhas de débito do código). */
  value: number;
}

export interface ImpliedRate {
  code: string | null;
  value: number;
  /** % a.a.; nulo quando não há PL de base nos dias apropriados. */
  impliedPct: number | null;
  /** Implícita − cadastrada (pontos percentuais); nulo sem uma das duas. */
  differencePct: number | null;
}

/**
 * A taxa anual implícita de um valor provisionado, nos dias apropriados até `upTo` (inclusive).
 * Nulo quando não há dia com PL de base.
 */
export function impliedAnnualPct(
  provisionValue: number,
  days: Pick<DayFee, 'date' | 'baseNetAssets' | 'accrualDays'>[],
  upTo: string,
  base: DayCountBase,
): number | null {
  const accrued = days
    .filter((day) => day.date <= upTo)
    .reduce((sum, day) => sum + (day.baseNetAssets * day.accrualDays) / base, 0);
  return accrued > 0 ? (provisionValue / accrued) * 100 : null;
}

/**
 * Confere cada código de provisão contra a taxa cadastrada (administração + gestão, % a.a.).
 * Código sem valor ou sem base não vira número.
 */
export function conferFees(
  provisions: ProvisionToCheck[],
  days: Pick<DayFee, 'date' | 'baseNetAssets' | 'accrualDays'>[],
  upTo: string,
  base: DayCountBase,
  registeredPct: number | null,
): ImpliedRate[] {
  return provisions.map((provision) => {
    const impliedPct = impliedAnnualPct(provision.value, days, upTo, base);
    return {
      code: provision.code,
      value: provision.value,
      impliedPct,
      differencePct:
        impliedPct !== null && registeredPct !== null ? impliedPct - registeredPct : null,
    };
  });
}
