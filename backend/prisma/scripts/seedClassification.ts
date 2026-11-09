/**
 * Carga inicial da classificação de investimento (ADR 0012, fase 2): as classes de ativo e
 * subclasses, os valores dos outros eixos, a subclasse padrão de cada categoria de instrumento
 * e a mesa padrão de cada classe de ativo. Depois disso, tudo se edita em Cadastro ›
 * Classificações. Rodar de novo não duplica (o nó se acha pelo código; o padrão e a regra,
 * pela ligação aberta).
 *
 * Uso: npm run taxonomy:seed (depois de npm run org:seed, que cria as mesas).
 */
import { prisma } from '../../src/shared/database/prisma';
import {
  INITIAL_CATEGORY_DEFAULTS,
  INITIAL_DESK_RULES,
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

  let rules = 0;
  const missingDesks: string[] = [];
  for (const [code, deskSlug] of Object.entries(INITIAL_DESK_RULES)) {
    const nodeId = ids.get(code);
    const desk = await prisma.orgUnit.findUnique({ where: { slug: deskSlug } });
    if (!desk) {
      missingDesks.push(deskSlug);
      continue;
    }
    if (!nodeId) continue;
    const open = await prisma.deskAssetClassRule.findFirst({ where: { nodeId, endedOn: null } });
    if (open) continue;
    await prisma.deskAssetClassRule.create({
      data: { deskId: desk.id, nodeId, startedOn: TODAY },
    });
    rules += 1;
  }

  console.log(
    `Classificação: ${nodes} nó(s), ${defaults} padrão(ões) por categoria e ${rules} regra(s) de mesa criados.`,
  );
  if (missingDesks.length > 0) {
    console.log(`Mesas ausentes (rode npm run org:seed antes): ${missingDesks.join(', ')}.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
