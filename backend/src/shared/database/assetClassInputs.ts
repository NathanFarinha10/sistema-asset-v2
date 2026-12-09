import type { AssetClassInputs } from '@shared/domain/assetClassResolution';

import { prisma } from './prisma';

/**
 * O que a resolução da classe de ativo precisa, lido da classificação vigente (ADR 0012): o
 * padrão de cada categoria, a exceção de cada ativo e os nós do eixo "classe de ativo". Só
 * leitura. Promovido a `shared/` porque Ativos e Risco leem o mesmo e um módulo não importa o
 * outro.
 */
export async function assetClassInputs(): Promise<AssetClassInputs> {
  const [defaults, exceptions, nodes] = await Promise.all([
    prisma.taxonomyCategoryDefault.findMany({ where: { endedOn: null } }),
    prisma.instrumentClassification.findMany({
      where: { endedOn: null, axis: 'classe_de_ativo' },
    }),
    prisma.taxonomyNodeVersion.findMany({
      where: { knownTo: null, validTo: null, node: { axis: 'classe_de_ativo' } },
      select: { nodeId: true, name: true, parentId: true },
    }),
  ]);
  return {
    categoryDefault: new Map(defaults.map((d) => [d.category, d.nodeId])),
    assetClassException: new Map(exceptions.map((e) => [e.instrumentId, e.nodeId])),
    parentOf: new Map(nodes.map((n) => [n.nodeId, n.parentId])),
    nodeName: new Map(nodes.map((n) => [n.nodeId, n.name])),
  };
}
