/**
 * O JSON com as chaves em ordem: o mesmo dado dá sempre o mesmo texto, qualquer que seja a ordem em
 * que as chaves foram montadas ou lidas do banco (o JSONB não guarda a ordem). Serve para comparar
 * conteúdo e para o hash que identifica uma execução do motor.
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, v]) => [key, sortKeys(v)]),
    );
  }
  return value;
}
