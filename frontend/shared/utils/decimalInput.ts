/**
 * Número digitado, no costume brasileiro: vírgula decimal e ponto de milhar (`1.234,56`). Sem
 * vírgula, pontos que separam grupos de três dígitos (`1.000`, `12.345.678`) são milhar; um ponto
 * só com outro número de casas (`8.05`) é decimal. Vazio ou inválido vira `NaN`.
 */
export function parseDecimalInput(text: string): number {
  const clean = text.trim().replace(/\s/g, '');
  if (!clean) return Number.NaN;
  const thousandsOnly = /^-?\d{1,3}(\.\d{3})+$/.test(clean);
  const normalized =
    clean.includes(',') || thousandsOnly ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

/** O número como se digita no Brasil (vírgula decimal, sem milhar), para preencher um campo. */
export function typedDecimal(value: number): string {
  return String(value).replace('.', ',');
}
