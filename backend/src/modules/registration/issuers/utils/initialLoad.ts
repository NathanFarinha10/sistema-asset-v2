/**
 * Carga inicial de emissores a partir da exportação do sistema anterior (`emissores.json`).
 *
 * O sistema anterior só conhece o CNPJ do emissor (pacote cadastro-mestre, Armadilha 7).
 * O nome sai, quando dá, do que a própria exportação já sabe: o fundo da casa com aquele
 * CNPJ, ou o prestador de algum fundo (o cabeçalho da carteira traz nome e CNPJ). O resto
 * fica sem nome, como pendência, até a consulta à Receita e à CVM.
 */

export interface LegacyIssuer {
  cnpj: string;
  nome_conhecido: string | null;
  e_fundo_da_casa: boolean;
  papeis: { chave: string; descricao: string; classe_anbima: string; fontes: string[] }[];
}

/** Nomes conhecidos por CNPJ, com a origem de cada um. */
export type KnownNames = ReadonlyMap<string, { name: string; source: string }>;

export interface PlannedIssuer {
  cnpj: string;
  name: string | null;
  nameSource: string | null;
  /** CNPJ do fundo da casa quando o emissor é ele (a cota do próprio fundo). */
  houseFundCnpj: string | null;
  /** Quantos papéis do sistema anterior apontam para este emissor. */
  instrumentCount: number;
}

export interface IssuerLoadPlan {
  issuers: PlannedIssuer[];
  pendencies: { kind: 'emissor_sem_nome'; cnpj: string; instrumentCount: number }[];
}

export function planIssuerLoad(legacy: LegacyIssuer[], knownNames: KnownNames): IssuerLoadPlan {
  const plan: IssuerLoadPlan = { issuers: [], pendencies: [] };
  for (const issuer of legacy) {
    const known = knownNames.get(issuer.cnpj);
    const name = issuer.nome_conhecido?.trim() || known?.name || null;
    const nameSource = issuer.nome_conhecido?.trim() ? 'sistema_anterior' : (known?.source ?? null);
    plan.issuers.push({
      cnpj: issuer.cnpj,
      name,
      nameSource,
      houseFundCnpj: issuer.e_fundo_da_casa ? issuer.cnpj : null,
      instrumentCount: issuer.papeis.length,
    });
    if (!name) {
      plan.pendencies.push({
        kind: 'emissor_sem_nome',
        cnpj: issuer.cnpj,
        instrumentCount: issuer.papeis.length,
      });
    }
  }
  return plan;
}
