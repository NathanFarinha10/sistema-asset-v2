import type { CreditCorrectableField, PlannedFact } from './legacyCreditLoad';

/**
 * O valor que vale de uma CCI: o fato da servicer com as correções do analista por cima (pacote
 * gestao-de-ccis, seção 1.1). No sistema anterior o `manual_keys` só protegia o campo da
 * importação; aqui a correção é uma linha com vigência, e este é o único lugar que a aplica,
 * para toda tela e todo motor lerem o mesmo número.
 */

export type CreditFactFields = Pick<PlannedFact, CreditCorrectableField>;

export interface FieldCorrectionValue {
  field: CreditCorrectableField;
  value: string | number;
}

export interface EffectiveFact<T extends CreditFactFields> {
  values: T;
  /** Os campos em que a correção do analista vale sobre a servicer. */
  correctedFields: CreditCorrectableField[];
}

/** A última correção de cada campo vale; a ordem da lista é a ordem em que foram registradas. */
export function applyCorrections<T extends CreditFactFields>(
  fact: T,
  corrections: readonly FieldCorrectionValue[],
): EffectiveFact<T> {
  const values: Record<string, unknown> = { ...fact };
  const corrected = new Set<CreditCorrectableField>();
  for (const correction of corrections) {
    values[correction.field] = correction.value;
    corrected.add(correction.field);
  }
  return { values: values as unknown as T, correctedFields: [...corrected] };
}
