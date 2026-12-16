/**
 * A carteira do dia na aba Carteira (pacote pagina-fundo, regra 8 e a "Composição do patrimônio
 * líquido"). Puro: a identidade do PL, a variação do PL e a classe de ativo de cada linha. As
 * provisões (e a comparação com as da anterior) moram em `provisionComparison`.
 */

import { describeAssetClass, type AssetClassInputs } from '@shared/domain/assetClassResolution';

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

/**
 * A variação do PL contra a carteira anterior da mesma subclasse, em %. Sem carteira anterior, ou com
 * PL anterior zero, não há variação. O PL muda também com aporte e resgate: o número não é retorno.
 */
export function plVariationPct(current: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return (current / previous - 1) * 100;
}

/**
 * O valor da PDD da linha: o valor de mercado × o % de provisão que o arquivo traz. Sem % (ou com
 * zero), a linha não tem PDD. É a mesma conta da PDD estimada da Análise.
 */
export function provisionAmount(marketValue: number, provisionPct: number | null): number | null {
  if (provisionPct === null || provisionPct === 0) return null;
  return marketValue * (provisionPct / 100);
}

export interface LineAssetClass {
  id: string;
  name: string;
}

/**
 * A classe de ativo de topo de cada linha da carteira que tem instrumento no cadastro (exceção do
 * ativo, senão o padrão da categoria; ADR 0012). Linha sem instrumento não entra no mapa; ativo
 * sem classe resolvida fica com "Sem classe".
 */
export function assetClassesOfLines(
  lines: { instrumentId: string | null }[],
  categories: ReadonlyMap<string, string | null>,
  inputs: AssetClassInputs,
): Map<string, LineAssetClass> {
  const out = new Map<string, LineAssetClass>();
  for (const line of lines) {
    const id = line.instrumentId;
    if (!id || out.has(id)) continue;
    const { top } = describeAssetClass(inputs, { id, category: categories.get(id) ?? null });
    out.set(id, { id: top?.id ?? 'sem_classe', name: top?.name ?? 'Sem classe' });
  }
  return out;
}
