/**
 * Classe de ativo de um ativo (ADR 0012). São funções puras, usadas pelo Cadastro
 * (classificações) e pela Operação (ativos, risco). Cada resposta diz de onde veio, para a
 * tela mostrar a origem do número.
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

/** O que a resolução precisa saber da classificação vigente (eixo "classe de ativo"). */
export interface AssetClassInputs {
  /** Categoria do instrumento → subclasse padrão. */
  categoryDefault: ReadonlyMap<string, string>;
  /** Instrumento → nó da exceção do ativo. */
  assetClassException: ReadonlyMap<string, string>;
  /** Nó → nó-pai (para subir da subclasse à classe de ativo). */
  parentOf: ReadonlyMap<string, string | null>;
  nodeName: ReadonlyMap<string, string>;
}

export interface AssetClassDescription {
  /** A classe de ativo de topo (ex.: Crédito privado). */
  top: { id: string; name: string | null } | null;
  /** A subclasse, quando o nó resolvido não é o próprio topo. */
  subclass: { id: string; name: string | null } | null;
  source: AssetClassSource | null;
}

/**
 * A classe de ativo de topo e a subclasse de um ativo, com a origem da decisão: a exceção do
 * ativo, senão o padrão da categoria. Sem nenhum dos dois, o ativo fica sem classe.
 */
export function describeAssetClass(
  inputs: AssetClassInputs,
  instrument: { id: string; category: string | null },
): AssetClassDescription {
  const { nodeId, source } = resolveAssetClass({
    instrumentException: inputs.assetClassException.get(instrument.id) ?? null,
    categoryDefault: instrument.category
      ? (inputs.categoryDefault.get(instrument.category) ?? null)
      : null,
  });
  if (!nodeId) return { top: null, subclass: null, source: null };
  const path = pathToRoot(nodeId, inputs.parentOf);
  const topId = path[path.length - 1];
  const named = (id: string) => ({ id, name: inputs.nodeName.get(id) ?? null });
  return {
    top: named(topId),
    subclass: path.length > 1 ? named(path[0]) : null,
    source,
  };
}
