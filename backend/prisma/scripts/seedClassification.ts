/**
 * Carga inicial da classificação de investimento (ADR 0012, fase 2): as classes de ativo e
 * subclasses, os valores dos outros eixos e a subclasse padrão de cada categoria de
 * instrumento. Depois disso, tudo se edita em Cadastro › Classificações. Rodar de novo não
 * duplica (o nó se acha pelo código; o padrão, pela ligação aberta).
 *
 * Uso: npm run taxonomy:seed
 */
import { prisma } from '../../src/shared/database/prisma';
import {
  INITIAL_CATEGORY_DEFAULTS,
  INITIAL_TAXONOMY,
  TAXONOMY_AXIS_IDS,
} from '../../src/shared/domain/classification';

const NOW = new Date();
const TODAY = new Date(`${NOW.toISOString().slice(0, 10)}T00:00:00.000Z`);

async function ensureNode(params: {
  axis: string;
  code: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
}): Promise<{ id: string; created: boolean }> {
  const existing = await prisma.taxonomyNode.findUnique({ where: { code: params.code } });
  if (existing) return { id: existing.id, created: false };
  const node = await prisma.taxonomyNode.create({
    data: {
      axis: params.axis,
      code: params.code,
      versions: {
        create: {
          name: params.name,
          parentId: params.parentId,
          sortOrder: params.sortOrder,
          validFrom: NOW,
          knownFrom: NOW,
        },
      },
    },
  });
  return { id: node.id, created: true };
}

async function main(): Promise<void> {
  let nodes = 0;
  const ids = new Map<string, string>();
  for (const axis of TAXONOMY_AXIS_IDS) {
    for (const [index, seed] of INITIAL_TAXONOMY[axis].entries()) {
      const top = await ensureNode({
        axis,
        code: seed.code,
        name: seed.name,
        parentId: null,
        sortOrder: (index + 1) * 10,
      });
      ids.set(seed.code, top.id);
      nodes += Number(top.created);
      for (const [childIndex, child] of (seed.children ?? []).entries()) {
        const sub = await ensureNode({
          axis,
          code: child.code,
          name: child.name,
          parentId: top.id,
          sortOrder: (childIndex + 1) * 10,
        });
        ids.set(child.code, sub.id);
        nodes += Number(sub.created);
      }
    }
  }

  let defaults = 0;
  for (const [category, code] of Object.entries(INITIAL_CATEGORY_DEFAULTS)) {
    const open = await prisma.taxonomyCategoryDefault.findFirst({
      where: { category, endedOn: null },
    });
    const nodeId = ids.get(code);
    if (open || !nodeId) continue;
    await prisma.taxonomyCategoryDefault.create({
      data: { category, nodeId, startedOn: TODAY },
    });
    defaults += 1;
  }

  console.log(`Classificação: ${nodes} nó(s) e ${defaults} padrão(ões) por categoria criados.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
