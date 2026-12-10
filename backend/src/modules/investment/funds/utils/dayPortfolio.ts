/**
 * A carteira do dia na aba Carteira (pacote pagina-fundo, regra 8 e a "Composição do patrimônio
 * líquido"). Puro: a identidade do PL e as provisões novas em relação à carteira anterior.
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

export interface ProvisionLine {
  code: string | null;
  /** `C` (a receber) ou `D` (a pagar). */
  direction: string | null;
  date: string | null;
  value: number;
}

const keyOf = (p: Pick<ProvisionLine, 'code' | 'direction'>) =>
  `${p.code ?? ''}|${p.direction ?? ''}`;

export interface ProvisionGroup {
  code: string | null;
  direction: string | null;
  count: number;
  total: number;
  /** Quantas linhas do grupo são novas em relação à carteira anterior. */
  newCount: number;
}

/**
 * As provisões por código e sentido, com a soma de cada grupo. O código tem outro significado em
 * cada administrador e não há tabela de categoria (pacote taxas-provisoes-extrato, armadilha 5):
 * por isso o agrupamento é pelo código, sem nomear o que ele é. A ordem: a pagar antes de a
 * receber, e dentro de cada sentido, o maior valor primeiro.
 */
export function groupProvisions(
  provisions: (ProvisionLine & { isNew: boolean })[],
): ProvisionGroup[] {
  const groups = new Map<string, ProvisionGroup>();
  for (const p of provisions) {
    const key = keyOf(p);
    const found = groups.get(key) ?? {
      code: p.code,
      direction: p.direction,
      count: 0,
      total: 0,
      newCount: 0,
    };
    found.count += 1;
    found.total += p.value;
    if (p.isNew) found.newCount += 1;
    groups.set(key, found);
  }
  const rank = (direction: string | null) => (direction === 'D' ? 0 : direction === 'C' ? 1 : 2);
  return [...groups.values()].sort(
    (a, b) =>
      rank(a.direction) - rank(b.direction) ||
      Math.abs(b.total) - Math.abs(a.total) ||
      (a.code ?? '').localeCompare(b.code ?? ''),
  );
}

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

/**
 * A variação do PL contra a carteira anterior da mesma classe, em %. Sem carteira anterior, ou com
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
