/**
 * Carga inicial da organização (ADR 0012): o grupo, as duas gestoras do cadastro de fundos,
 * as cinco áreas, as mesas que a navegação tinha antes do ADR e os cargos. Depois disso, tudo
 * se edita em Gestão › Organização. Rodar de novo não duplica nada (a unidade se acha pelo
 * slug; o cargo, pelo nome).
 *
 * Uso: npm run org:seed
 */
import { prisma } from '../../src/shared/database/prisma';
import { INITIAL_JOB_TITLES, type AreaKind } from '../../src/shared/domain/organization';

const NOW = new Date();

interface UnitSeed {
  slug: string;
  kind: 'grupo' | 'gestora' | 'area' | 'mesa';
  name: string;
  parentSlug?: string;
  cnpj?: string;
  areaKind?: AreaKind;
  specialty?: string;
}

const UNITS: UnitSeed[] = [
  { slug: 'grupo-highpar', kind: 'grupo', name: 'Grupo Highpar' },
  {
    slug: 'high-asset',
    kind: 'gestora',
    name: 'HIGH ASSET',
    parentSlug: 'grupo-highpar',
    cnpj: '45036300000169',
  },
  {
    slug: 'high-gestao',
    kind: 'gestora',
    name: 'HIGH GESTÃO E INVESTIMENTOS',
    parentSlug: 'grupo-highpar',
    cnpj: '08647754000140',
  },
  {
    slug: 'investimentos',
    kind: 'area',
    name: 'Investimentos',
    parentSlug: 'grupo-highpar',
    areaKind: 'investimentos',
  },
  {
    slug: 'risco-compliance',
    kind: 'area',
    name: 'Risco e compliance',
    parentSlug: 'grupo-highpar',
    areaKind: 'risco_compliance',
  },
  {
    slug: 'operacoes',
    kind: 'area',
    name: 'Operações',
    parentSlug: 'grupo-highpar',
    areaKind: 'operacoes',
  },
  {
    slug: 'comercial-ri',
    kind: 'area',
    name: 'Comercial e RI',
    parentSlug: 'grupo-highpar',
    areaKind: 'comercial_ri',
  },
  {
    slug: 'corporativo',
    kind: 'area',
    name: 'Corporativo',
    parentSlug: 'grupo-highpar',
    areaKind: 'corporativo',
  },
  // As mesas de antes do ADR 0012: o slug e a especialidade são os ids da navegação.
  {
    slug: 'credito',
    kind: 'mesa',
    name: 'Crédito privado',
    parentSlug: 'investimentos',
    specialty: 'credito',
  },
  {
    slug: 'real-estate',
    kind: 'mesa',
    name: 'Real estate',
    parentSlug: 'investimentos',
    specialty: 'real-estate',
  },
  {
    slug: 'renda-fixa',
    kind: 'mesa',
    name: 'Renda fixa e caixa',
    parentSlug: 'investimentos',
    specialty: 'renda-fixa',
  },
  {
    slug: 'renda-variavel',
    kind: 'mesa',
    name: 'Renda variável e fundos',
    parentSlug: 'investimentos',
    specialty: 'renda-variavel',
  },
  {
    slug: 'derivativos',
    kind: 'mesa',
    name: 'Derivativos',
    parentSlug: 'investimentos',
    specialty: 'derivativos',
  },
];

async function main(): Promise<void> {
  let createdUnits = 0;
  const ids = new Map<string, string>();
  for (const seed of UNITS) {
    const existing = await prisma.orgUnit.findUnique({ where: { slug: seed.slug } });
    if (existing) {
      ids.set(seed.slug, existing.id);
      continue;
    }
    const parentId = seed.parentSlug ? ids.get(seed.parentSlug) : undefined;
    if (seed.parentSlug && !parentId) throw new Error(`Unidade-mãe ausente: ${seed.parentSlug}`);
    const unit = await prisma.orgUnit.create({
      data: {
        slug: seed.slug,
        kind: seed.kind,
        versions: {
          create: {
            name: seed.name,
            parentId: parentId ?? null,
            cnpj: seed.cnpj ?? null,
            areaKind: seed.areaKind ?? null,
            specialty: seed.specialty ?? null,
            validFrom: NOW,
            knownFrom: NOW,
          },
        },
      },
    });
    ids.set(seed.slug, unit.id);
    createdUnits += 1;
  }

  let createdTitles = 0;
  for (const [index, title] of INITIAL_JOB_TITLES.entries()) {
    const existing = await prisma.jobTitle.findUnique({ where: { name: title.name } });
    if (existing) continue;
    await prisma.jobTitle.create({
      data: { name: title.name, areaKind: title.areaKind, sortOrder: (index + 1) * 10 },
    });
    createdTitles += 1;
  }

  console.log(
    `Organização: ${createdUnits} unidade(s) e ${createdTitles} cargo(s) criados ` +
      `(${UNITS.length} unidades e ${INITIAL_JOB_TITLES.length} cargos na carga).`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
