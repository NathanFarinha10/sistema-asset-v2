/**
 * Classe de ativo de um ativo e mesa de uma posição (ADR 0012, fase 2). São funções puras,
 * usadas pelo Cadastro (classificações) e pela Operação (ativos, fundos). Cada resposta diz
 * de onde veio, para a tela mostrar a origem do número.
 */

export type AssetClassSource = 'excecao_do_ativo' | 'padrao_da_categoria';

export interface AssetClassResolution {
  nodeId: string | null;
  source: AssetClassSource | null;
}

/** A exceção do ativo vence o padrão da categoria; sem nenhum dos dois, o ativo fica sem classe. */
export function resolveAssetClass(input: {
  instrumentException: string | null;
  categoryDefault: string | null;
}): AssetClassResolution {
  if (input.instrumentException) {
    return { nodeId: input.instrumentException, source: 'excecao_do_ativo' };
  }
  if (input.categoryDefault)
    return { nodeId: input.categoryDefault, source: 'padrao_da_categoria' };
  return { nodeId: null, source: null };
}

/** O caminho do nó até o topo (o próprio nó primeiro). Para em ciclo, por segurança. */
export function pathToRoot(nodeId: string, parentOf: ReadonlyMap<string, string | null>): string[] {
  const path: string[] = [];
  let cursor: string | null = nodeId;
  while (cursor && !path.includes(cursor)) {
    path.push(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return path;
}

export type DeskSource = 'excecao_da_posicao' | 'regra_da_classe' | 'herdado_do_ativo';

export interface DeskResolution {
  /** O id da mesa (unidade da organização), quando veio da exceção ou da regra. */
  deskId: string | null;
  /** O slug herdado do campo `mesa` do instrumento, quando nada mais decidiu. */
  legacySlug: string | null;
  source: DeskSource | null;
  /** O nó da classificação cuja regra decidiu (o mais específico com regra). */
  ruleNodeId: string | null;
}

/**
 * A mesa de uma posição, nesta ordem:
 * 1. a exceção para este ativo neste fundo;
 * 2. a regra do nó mais específico da classe de ativo (a subclasse vence a classe);
 * 3. o valor herdado do instrumento, de antes da fase 2.
 */
export function resolveDesk(input: {
  positionOverride: string | null;
  assetClassPath: string[];
  rules: ReadonlyMap<string, string>;
  legacySlug: string | null;
}): DeskResolution {
  if (input.positionOverride) {
    return {
      deskId: input.positionOverride,
      legacySlug: null,
      source: 'excecao_da_posicao',
      ruleNodeId: null,
    };
  }
  for (const nodeId of input.assetClassPath) {
    const deskId = input.rules.get(nodeId);
    if (deskId) return { deskId, legacySlug: null, source: 'regra_da_classe', ruleNodeId: nodeId };
  }
  if (input.legacySlug) {
    return {
      deskId: null,
      legacySlug: input.legacySlug,
      source: 'herdado_do_ativo',
      ruleNodeId: null,
    };
  }
  return { deskId: null, legacySlug: null, source: null, ruleNodeId: null };
}
