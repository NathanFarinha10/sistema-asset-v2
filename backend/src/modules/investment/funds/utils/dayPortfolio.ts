/**
 * A carteira do dia na aba Carteira (pacote pagina-fundo, regra 8 e a "Composição do patrimônio
 * líquido"). Puro: a identidade do PL e as provisões novas em relação à carteira anterior.
 */

export interface PlIdentity {
  totalAssets: number;
  receivables: number;
  payables: number;
  netAssets: number;
  /** Ativos + a receber − a pagar − PL; zero quando fecha. */
  difference: number;
  /** Fecha dentro de um centavo. */
  closes: boolean;
}

/**
 * Ativos + a receber − a pagar = PL. Sem a receber ou a pagar no arquivo, contam zero. A
 * diferença não é corrigida aqui: ela é o que a Reconciliação investiga.
 */
export function plIdentity(input: {
  totalAssets: number;
  receivables: number | null;
  payables: number | null;
  netAssets: number;
}): PlIdentity {
  const receivables = input.receivables ?? 0;
  const payables = input.payables ?? 0;
  const difference = input.totalAssets + receivables - payables - input.netAssets;
  return {
    totalAssets: input.totalAssets,
    receivables,
    payables,
    netAssets: input.netAssets,
    difference,
    closes: Math.abs(difference) < 0.01,
  };
}

export interface ProvisionLine {
  code: string | null;
  /** `C` (a receber) ou `D` (a pagar). */
  direction: string | null;
  date: string | null;
  value: number;
}

const keyOf = (p: Pick<ProvisionLine, 'code' | 'direction'>) =>
  `${p.code ?? ''}|${p.direction ?? ''}`;

/**
 * Marca as provisões novas (regra 8): a que não existia na carteira anterior da mesma classe,
 * por código e sentido. Sem carteira anterior, nenhuma é nova (não há com o que comparar).
 */
export function markNewProvisions(
  current: ProvisionLine[],
  previous: ProvisionLine[] | null,
): (ProvisionLine & { isNew: boolean })[] {
  if (previous === null) return current.map((p) => ({ ...p, isNew: false }));
  const before = new Set(previous.map(keyOf));
  return current.map((p) => ({ ...p, isNew: !before.has(keyOf(p)) }));
}
