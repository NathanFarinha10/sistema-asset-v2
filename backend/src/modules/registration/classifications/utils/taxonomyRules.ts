import { TAXONOMY_AXES, type TaxonomyAxis } from '@shared/domain/classification';

/**
 * Onde um nó pode ficar (ADR 0012, fase 2). Só a classe de ativo é árvore, com dois níveis:
 * classe de ativo e subclasse. Os outros eixos são listas.
 */
export function nodeParentProblem(
  axis: TaxonomyAxis,
  parent: { axis: string; hasParent: boolean } | null,
): string | null {
  if (!parent) return null;
  const tree = TAXONOMY_AXES.find((a) => a.id === axis)?.tree ?? false;
  if (!tree) return 'Este eixo é uma lista: o valor não fica dentro de outro.';
  if (parent.axis !== axis) return 'A subclasse fica dentro de uma classe de ativo.';
  if (parent.hasParent) return 'A árvore tem dois níveis: classe de ativo e subclasse.';
  return null;
}

/** O código do nó a partir do nome: sem acento, minúsculo, com hífen; o repetido ganha número. */
export function codeFrom(name: string, taken: ReadonlySet<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'valor';
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
