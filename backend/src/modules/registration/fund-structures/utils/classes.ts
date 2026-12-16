import type { ClassKind } from '../types/fundStructure.types';

/**
 * Tipo **sugerido** da subclasse pelo nome (`inferClassKind`): "… SUB", "… MZ", "SENIOR". É só
 * palpite: o tipo do FII HIGH na ficha antiga estava invertido, e por isso o cadastro novo
 * pede o tipo confirmado (pacote cadastro-mestre, Armadilha 1 e "Não trazer").
 */
export function suggestClassKind(name: string): Exclude<ClassKind, 'unica'> | null {
  const text = name.toUpperCase();
  if (/\bSUB\b|SUBORDINAD/.test(text)) return 'subordinada';
  if (/\bMZ\b|\bMEZ\b|MEZANIN/.test(text)) return 'mezanino';
  if (/\bSEN\b|SENIOR|SÊNIOR/.test(text)) return 'senior';
  return null;
}

/**
 * Nome da subclasse para leitura: "Senior I", "Mezanino I", "Subordinada". Vem do nome que a
 * fonte usa ("FII HIGH SENIOR II", "FII HIGH MZ"), sem o nome do fundo.
 */
export function classDisplayName(kind: ClassKind, sourceName: string): string {
  if (kind === 'unica') return 'Classe única';
  const base = { senior: 'Senior', mezanino: 'Mezanino', subordinada: 'Subordinada' }[kind];
  const ordinal = /\b(I{1,3}|IV|V|\d)\s*$/i.exec(sourceName.trim())?.[1]?.toUpperCase();
  return ordinal ? `${base} ${ordinal}` : base;
}
