import { ALLOWED_PARENTS, ORG_UNIT_KINDS, type OrgUnitKind } from '@shared/domain/organization';

/**
 * As regras da organização (ADR 0012), puras e testadas. O service as aplica antes de gravar;
 * o que não passa vira erro com código estável, nunca dado errado em silêncio.
 */

/**
 * O tipo de unidade ainda existe no sistema? As unidades `mesa`, de antes de 09/12/2026, seguem
 * no banco sem uso (corrigir não apaga) e ficam fora da árvore e dos catálogos.
 */
export function isOrgUnitKind(kind: string): kind is OrgUnitKind {
  return (ORG_UNIT_KINDS as readonly string[]).includes(kind);
}

/** O problema de pôr uma unidade debaixo de outra, ou nulo se pode. */
export function parentProblem(kind: OrgUnitKind, parentKind: OrgUnitKind | null): string | null {
  const allowed = ALLOWED_PARENTS[kind];
  if (allowed.length === 0) {
    return parentKind === null ? null : 'O grupo fica no topo: não tem unidade-mãe.';
  }
  if (parentKind === null) return 'Escolha onde a unidade fica.';
  if (!allowed.includes(parentKind)) {
    const names: Record<OrgUnitKind, string> = {
      grupo: 'o grupo',
      gestora: 'uma gestora',
      area: 'uma área',
    };
    return `Esta unidade fica dentro de ${allowed.map((k) => names[k]).join(' ou ')}.`;
  }
  return null;
}

/** O identificador da unidade a partir do nome: sem acento, minúsculo, com hífen. */
export function slugFrom(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'unidade'
  );
}

/** O primeiro identificador livre: `nome`, `nome-2`, `nome-3`... */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
