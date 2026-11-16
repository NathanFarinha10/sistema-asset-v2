import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { InstrumentProfile, ProfileField, ProfileValue } from '../schemas/profile.schemas';

/**
 * A ficha por tipo na tela (funções puras): como cada valor aparece, quanto do grupo está
 * preenchido e o que mudou no formulário. A tela não valida a regra do campo: a API confere.
 */

export function formatProfileValue(field: ProfileField, value: ProfileValue | undefined): string {
  if (value === undefined || value === '') return '—';
  switch (field.tipo) {
    case 'boolean':
      return value === true ? 'Sim' : 'Não';
    case 'date':
      return typeof value === 'string' ? formatDate(value) : String(value);
    case 'cnpj':
      return typeof value === 'string' ? (formatCnpj(value) ?? value) : String(value);
    case 'money':
      return typeof value === 'number' ? formatCurrency(value) : String(value);
    case 'percent':
      return typeof value === 'number' ? `${formatNumber(value, 2)}%` : String(value);
    case 'integer':
    case 'decimal':
      return typeof value === 'number'
        ? formatNumber(value, field.tipo === 'integer' ? 0 : 2)
        : String(value);
    case 'enum':
      return field.opcoes?.find((option) => option.id === value)?.nome ?? String(value);
    default:
      return String(value);
  }
}

/** Quantos campos do grupo estão preenchidos. */
export function filledCount(
  group: InstrumentProfile['grupos'][number],
  values: InstrumentProfile['valores']
): { filled: number; total: number } {
  const filled = group.campos.filter((field) => values[field.chave] !== undefined).length;
  return { filled, total: group.campos.length };
}

/** O formulário guarda tudo em texto (ou sim/não); `''` = em branco. */
export type ProfileFormValue = string | boolean | null;

export function toFormValues(profile: InstrumentProfile): Record<string, ProfileFormValue> {
  const form: Record<string, ProfileFormValue> = {};
  for (const field of profile.grupos.flatMap((group) => group.campos)) {
    const value = profile.valores[field.chave];
    form[field.chave] =
      field.tipo === 'boolean'
        ? typeof value === 'boolean'
          ? value
          : null
        : value === undefined
          ? ''
          : String(value);
  }
  return form;
}

const NUMERIC = new Set(['integer', 'decimal', 'money', 'percent']);

/** Converte o texto digitado ("1.500,25") para o valor que a API recebe. */
function parseInput(field: ProfileField, raw: ProfileFormValue): ProfileValue | null | string {
  if (raw === null || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  if (NUMERIC.has(field.tipo)) {
    // pt-BR: com vírgula, o ponto é milhar; sem vírgula, "1.500.000" também é milhar.
    const text = raw.trim();
    const normalized = text.includes(',')
      ? text.replace(/\./g, '').replace(',', '.')
      : /^\d{1,3}(\.\d{3})+$/.test(text)
        ? text.replace(/\./g, '')
        : text;
    const n = Number(normalized.trim());
    return Number.isFinite(n) ? n : raw;
  }
  return raw.trim();
}

/**
 * Só o que mudou vai para a API (merge parcial): o campo apagado vai como `null`; o número
 * digitado vai como número. Valor que não converte vai como veio, e a API explica o erro.
 */
export function profilePatch(
  profile: InstrumentProfile,
  form: Record<string, ProfileFormValue>
): Record<string, ProfileValue | null | string> {
  const patch: Record<string, ProfileValue | null | string> = {};
  for (const field of profile.grupos.flatMap((group) => group.campos)) {
    const next = parseInput(field, form[field.chave] ?? null);
    const current = profile.valores[field.chave] ?? null;
    if (next !== current) patch[field.chave] = next;
  }
  return patch;
}
