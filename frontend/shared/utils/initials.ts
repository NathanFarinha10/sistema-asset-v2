/**
 * As iniciais de um nome para o círculo do usuário: a primeira letra do primeiro e do último
 * nome ("Maria da Silva" → "MS"). Nome de uma palavra só dá uma letra; vazio dá "?".
 */
export function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /\p{L}/u.test(part));
  if (parts.length === 0) return '?';
  const first = [...parts[0]].find((char) => /\p{L}/u.test(char)) ?? '?';
  if (parts.length === 1) return first.toLocaleUpperCase('pt-BR');
  const last = [...parts[parts.length - 1]].find((char) => /\p{L}/u.test(char)) ?? '';
  return `${first}${last}`.toLocaleUpperCase('pt-BR');
}
