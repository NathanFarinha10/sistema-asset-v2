import type { IssuerLoadPlan } from './initialLoad';

type FieldSource = { fonte: string; autor: string | null; em: string };

export interface IssuerLoadRows {
  issuers: { id: string; cnpj: string }[];
  issuerVersions: {
    id: string;
    issuerId: string;
    name: string | null;
    nameSource: string | null;
    houseFundId: string | null;
    fieldSources: Record<string, FieldSource>;
    validFrom: Date;
    knownFrom: Date;
  }[];
}

/**
 * Transforma o plano de emissores nas linhas das tabelas (função pura). `fundIdByCnpj` liga o
 * emissor que é fundo da casa ao fundo já cadastrado. O emissor vale desde a carga: o sistema
 * anterior não registra desde quando ele existe.
 */
export function toIssuerLoadRows(
  plan: IssuerLoadPlan,
  fundIdByCnpj: ReadonlyMap<string, string>,
  options: { knownAt: Date; newId: () => string },
): IssuerLoadRows {
  const { knownAt, newId } = options;
  const rows: IssuerLoadRows = { issuers: [], issuerVersions: [] };
  for (const issuer of plan.issuers) {
    const issuerId = newId();
    rows.issuers.push({ id: issuerId, cnpj: issuer.cnpj });
    rows.issuerVersions.push({
      id: newId(),
      issuerId,
      name: issuer.name,
      nameSource: issuer.nameSource,
      houseFundId: issuer.houseFundCnpj ? (fundIdByCnpj.get(issuer.houseFundCnpj) ?? null) : null,
      fieldSources: issuer.name
        ? {
            name: {
              fonte: issuer.nameSource ?? 'sistema_anterior',
              autor: null,
              em: knownAt.toISOString(),
            },
          }
        : {},
      validFrom: knownAt,
      knownFrom: knownAt,
    });
  }
  return rows;
}
