import { ALLOWED_PARENTS, type OrgUnitKind } from '@shared/domain/organization';

/**
 * As regras da organização (ADR 0012), puras e testadas. O service as aplica antes de gravar;
 * o que não passa vira erro com código estável, nunca dado errado em silêncio.
 */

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
      mesa: 'uma mesa',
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

/**
 * A soma das parcelas das mesas de um fundo não passa de 100%. Ligação sem parcela não
 * entra na soma (a mesa participa sem fatia definida).
 */
export function shareProblem(
  activeShares: (number | null)[],
  newShare: number | null,
): string | null {
  if (newShare === null) return null;
  const total = activeShares.reduce<number>((sum, share) => sum + (share ?? 0), 0) + newShare;
  return total > 100 + 1e-9
    ? `As parcelas das mesas deste fundo somariam ${total.toLocaleString('pt-BR')}%: o máximo é 100%.`
    : null;
}
