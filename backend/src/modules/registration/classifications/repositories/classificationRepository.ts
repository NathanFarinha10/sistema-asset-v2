import { prisma } from '@shared/database/prisma';

/**
 * A classificação de investimento no banco (ADR 0012, fase 2). Nó: identidade + versões
 * bitemporais. Padrões, exceções, mandatos e regras de mesa: linhas com período, que se fecham
 * e não se apagam. As mesas são lidas da organização (só leitura; o módulo não importa outro).
 */

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

export interface NodeFields {
  name: string;
  parentId: string | null;
  description: string | null;
  sortOrder: number;
}

/** Os nós com a versão que vale agora, como sabemos agora; `closed` se não há versão aberta. */
export async function currentNodes() {
  const nodes = await prisma.taxonomyNode.findMany({
    include: { versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' } } },
    orderBy: { createdAt: 'asc' },
  });
  return nodes.map((node) => {
    const open = node.versions.find((v) => v.validTo === null) ?? null;
    return { id: node.id, code: node.code, axis: node.axis, version: open, closed: open === null };
  });
}
export type CurrentNode = Awaited<ReturnType<typeof currentNodes>>[number];

export async function codes(): Promise<Set<string>> {
  return new Set(
    (await prisma.taxonomyNode.findMany({ select: { code: true } })).map((n) => n.code),
  );
}

export async function createNode(params: {
  axis: string;
  code: string;
  fields: NodeFields;
  userId: string | null;
}) {
  const now = new Date();
  return prisma.taxonomyNode.create({
    data: {
      axis: params.axis,
      code: params.code,
      createdBy: params.userId,
      versions: {
        create: { ...params.fields, validFrom: now, knownFrom: now, recordedBy: params.userId },
      },
    },
  });
}

/**
 * Muda o nó a partir de agora (ADR 0004): a versão aberta deixa de ser o que sabemos, uma cópia
 * dela vale até agora, e a nova vale a partir de agora. Com `fields` nulo, o nó é encerrado.
 */
export async function changeNode(params: {
  nodeId: string;
  fields: NodeFields | null;
  userId: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const open = await tx.taxonomyNodeVersion.findFirst({
      where: { nodeId: params.nodeId, knownTo: null, validTo: null },
    });
    if (!open) return null;
    await tx.taxonomyNodeVersion.update({ where: { id: open.id }, data: { knownTo: now } });
    await tx.taxonomyNodeVersion.create({
      data: {
        nodeId: open.nodeId,
        name: open.name,
        parentId: open.parentId,
        description: open.description,
        sortOrder: open.sortOrder,
        validFrom: open.validFrom,
        validTo: now,
        knownFrom: now,
        recordedBy: params.userId,
      },
    });
    if (params.fields) {
      await tx.taxonomyNodeVersion.create({
        data: {
          nodeId: params.nodeId,
          ...params.fields,
          validFrom: now,
          knownFrom: now,
          recordedBy: params.userId,
        },
      });
    }
    return open;
  });
}

/** Quantas ligações abertas usam o nó (para não encerrar um nó em uso). */
export async function openUsage(nodeId: string) {
  const [defaults, instruments, funds, rules] = await Promise.all([
    prisma.taxonomyCategoryDefault.count({ where: { nodeId, endedOn: null } }),
    prisma.instrumentClassification.count({ where: { nodeId, endedOn: null } }),
    prisma.fundClassification.count({ where: { nodeId, endedOn: null } }),
    prisma.deskAssetClassRule.count({ where: { nodeId, endedOn: null } }),
  ]);
  return { defaults, instruments, funds, rules };
}

/* ------------------------------ ligações com período ------------------------------ */

export const openCategoryDefaults = () =>
  prisma.taxonomyCategoryDefault.findMany({ where: { endedOn: null } });
export const openInstrumentClassifications = () =>
  prisma.instrumentClassification.findMany({ where: { endedOn: null } });
export const openFundClassifications = () =>
  prisma.fundClassification.findMany({ where: { endedOn: null } });
export const openDeskRules = () => prisma.deskAssetClassRule.findMany({ where: { endedOn: null } });
export const openDeskOverrides = () =>
  prisma.deskPositionOverride.findMany({ where: { endedOn: null } });

/** Troca o padrão da categoria: fecha o aberto e, se houver nó, abre o novo. */
export async function setCategoryDefault(
  category: string,
  nodeId: string | null,
  today: string,
  userId: string | null,
) {
  return prisma.$transaction(async (tx) => {
    await tx.taxonomyCategoryDefault.updateMany({
      where: { category, endedOn: null },
      data: { endedOn: day(today), endedBy: userId },
    });
    if (nodeId) {
      await tx.taxonomyCategoryDefault.create({
        data: { category, nodeId, startedOn: day(today), assignedBy: userId },
      });
    }
  });
}

/** Troca a classificação do ativo num eixo: fecha a aberta e abre a nova. */
export async function setInstrumentClassification(params: {
  instrumentId: string;
  axis: string;
  nodeId: string;
  note: string | null;
  today: string;
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.instrumentClassification.updateMany({
      where: { instrumentId: params.instrumentId, axis: params.axis, endedOn: null },
      data: { endedOn: day(params.today), endedBy: params.userId },
    });
    return tx.instrumentClassification.create({
      data: {
        instrumentId: params.instrumentId,
        axis: params.axis,
        nodeId: params.nodeId,
        note: params.note,
        startedOn: day(params.today),
        assignedBy: params.userId,
      },
    });
  });
}

export const findInstrumentClassification = (id: string) =>
  prisma.instrumentClassification.findUnique({ where: { id } });
export const endInstrumentClassification = (id: string, today: string, userId: string | null) =>
  prisma.instrumentClassification.update({
    where: { id },
    data: { endedOn: day(today), endedBy: userId },
  });

/** Troca a classificação do mandato do fundo (ou de uma classe dele) num eixo. */
export async function setFundClassification(params: {
  fundId: string;
  classId: string | null;
  axis: string;
  nodeId: string;
  today: string;
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.fundClassification.updateMany({
      where: {
        fundId: params.fundId,
        classId: params.classId,
        axis: params.axis,
        endedOn: null,
      },
      data: { endedOn: day(params.today), endedBy: params.userId },
    });
    return tx.fundClassification.create({
      data: {
        fundId: params.fundId,
        classId: params.classId,
        axis: params.axis,
        nodeId: params.nodeId,
        startedOn: day(params.today),
        assignedBy: params.userId,
      },
    });
  });
}

export const findFundClassification = (id: string) =>
  prisma.fundClassification.findUnique({ where: { id } });
export const endFundClassification = (id: string, today: string, userId: string | null) =>
  prisma.fundClassification.update({
    where: { id },
    data: { endedOn: day(today), endedBy: userId },
  });

/** Troca a mesa padrão de um nó: fecha a regra aberta e, se houver mesa, abre a nova. */
export async function setDeskRule(
  nodeId: string,
  deskId: string | null,
  today: string,
  userId: string | null,
) {
  return prisma.$transaction(async (tx) => {
    await tx.deskAssetClassRule.updateMany({
      where: { nodeId, endedOn: null },
      data: { endedOn: day(today), endedBy: userId },
    });
    if (deskId) {
      await tx.deskAssetClassRule.create({
        data: { nodeId, deskId, startedOn: day(today), assignedBy: userId },
      });
    }
  });
}

/** Põe a exceção de mesa de um ativo num fundo (fecha a aberta do mesmo par). */
export async function setDeskOverride(params: {
  fundId: string;
  instrumentId: string;
  deskId: string;
  note: string | null;
  today: string;
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.deskPositionOverride.updateMany({
      where: { fundId: params.fundId, instrumentId: params.instrumentId, endedOn: null },
      data: { endedOn: day(params.today), endedBy: params.userId },
    });
    return tx.deskPositionOverride.create({
      data: {
        fundId: params.fundId,
        instrumentId: params.instrumentId,
        deskId: params.deskId,
        note: params.note,
        startedOn: day(params.today),
        assignedBy: params.userId,
      },
    });
  });
}

export const findDeskOverride = (id: string) =>
  prisma.deskPositionOverride.findUnique({ where: { id } });
export const endDeskOverride = (id: string, today: string, userId: string | null) =>
  prisma.deskPositionOverride.update({
    where: { id },
    data: { endedOn: day(today), endedBy: userId },
  });

/* ------------------------------ leituras de outros cadastros ------------------------------ */

/** As mesas vivas da organização (id, slug, nome). */
export async function liveDesks() {
  const units = await prisma.orgUnit.findMany({
    where: { kind: 'mesa' },
    include: {
      versions: { where: { knownTo: null, validTo: null }, select: { name: true }, take: 1 },
    },
  });
  return units
    .filter((u) => u.versions[0])
    .map((u) => ({ id: u.id, slug: u.slug, name: u.versions[0].name }));
}

/** Os instrumentos como o cadastro os vê hoje: nome, categoria e a mesa herdada. */
export async function currentInstruments() {
  const versions = await prisma.instrumentVersion.findMany({
    where: { knownTo: null, validTo: null },
    orderBy: { validFrom: 'desc' },
    select: { instrumentId: true, name: true, category: true, desk: true },
  });
  const seen = new Map<string, (typeof versions)[number]>();
  for (const v of versions) if (!seen.has(v.instrumentId)) seen.set(v.instrumentId, v);
  return [...seen.values()];
}

/** Os fundos como o cadastro os vê hoje, com o tipo ANBIMA e as classes vivas. */
export async function currentFunds() {
  const funds = await prisma.fund.findMany({
    select: {
      id: true,
      cnpj: true,
      versions: {
        where: { knownTo: null, validTo: null },
        select: { name: true, anbimaTypeCode: true },
        take: 1,
      },
      classes: {
        select: {
          id: true,
          versions: {
            where: { knownTo: null, validTo: null },
            select: { name: true },
            take: 1,
          },
        },
      },
    },
  });
  return funds
    .filter((f) => f.versions[0])
    .map((f) => ({
      id: f.id,
      cnpj: f.cnpj,
      name: f.versions[0].name,
      anbimaTypeCode: f.versions[0].anbimaTypeCode,
      classes: f.classes
        .filter((c) => c.versions[0])
        .map((c) => ({ id: c.id, name: c.versions[0].name })),
    }));
}

export const instrumentExists = async (id: string) =>
  (await prisma.instrument.count({ where: { id } })) > 0;
export const fundExists = async (id: string) => (await prisma.fund.count({ where: { id } })) > 0;
export const classOfFund = (classId: string, fundId: string) =>
  prisma.fundClass.findFirst({ where: { id: classId, fundId } });
