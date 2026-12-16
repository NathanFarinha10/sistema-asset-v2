import type { Prisma } from '@prisma/client';

import { planEndValidity, planRecordFact, type BitemporalRow } from '@shared/database/bitemporal';
import { ensureIssuer } from '@shared/database/issuerRegistry';
import { prisma } from '@shared/database/prisma';
import { closeWorkItems } from '@shared/database/workQueue';

import type { InstrumentFields } from '../utils/edit';
import type { FieldSource } from '../utils/loadRows';
import { planIdentifierMove, type MergeRecord } from '../utils/merge';

/**
 * A escrita do cadastro de instrumentos. Nada se apaga: a versão e o identificador são
 * bitemporais (ADR 0004), e cada operação que toca mais de uma tabela é uma transação.
 */

type Tx = Prisma.TransactionClient;

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

/** O que uma linha de versão guarda além das datas. */
interface VersionData extends InstrumentFields {
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

const toRow = (v: {
  id: string;
  instrumentId: string;
  name: string;
  category: string;
  mold: string;
  issuerCnpj: string | null;
  notes: string | null;
  fieldSources: unknown;
  recordedBy: string | null;
  validFrom: Date;
  validTo: Date | null;
  knownFrom: Date;
  knownTo: Date | null;
}): BitemporalRow<VersionData> => ({
  rowId: v.id,
  entityId: v.instrumentId,
  data: {
    name: v.name,
    category: v.category as InstrumentFields['category'],
    mold: v.mold as InstrumentFields['mold'],
    issuerCnpj: v.issuerCnpj,
    notes: v.notes,
    fieldSources: (v.fieldSources ?? {}) as Record<string, FieldSource>,
    recordedBy: v.recordedBy,
  },
  validFrom: v.validFrom,
  validTo: v.validTo,
  knownFrom: v.knownFrom,
  knownTo: v.knownTo,
});

const versionCreate = (
  instrumentId: string,
  row: Omit<BitemporalRow<VersionData>, 'rowId' | 'entityId'>,
) => ({
  instrumentId,
  name: row.data.name,
  category: row.data.category,
  mold: row.data.mold,
  issuerCnpj: row.data.issuerCnpj,
  notes: row.data.notes,
  fieldSources: toJson(row.data.fieldSources),
  recordedBy: row.data.recordedBy,
  validFrom: row.validFrom,
  validTo: row.validTo,
  knownFrom: row.knownFrom,
  knownTo: row.knownTo,
});

/** As linhas de versão que o sistema conhece hoje (o conhecimento em aberto). */
export async function knownVersions(instrumentId: string) {
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map(toRow);
}

export async function instrumentExists(id: string) {
  return (await prisma.instrument.count({ where: { id } })) > 0;
}

/** Quem é o dono de um identificador hoje, se houver (o rótulo vale por fonte). */
export async function identifierOwner(kind: string, value: string, source: string, now: Date) {
  const row = await prisma.instrumentIdentifier.findFirst({
    where: {
      kind,
      value,
      ...(kind === 'rotulo_fonte' ? { source } : {}),
      knownTo: null,
      OR: [{ validTo: null }, { validTo: { gt: now } }],
    },
    select: { instrumentId: true },
  });
  return row?.instrumentId ?? null;
}

export async function instrumentName(id: string) {
  const row = await prisma.instrumentVersion.findFirst({
    where: { instrumentId: id, knownTo: null },
    orderBy: { validFrom: 'desc' },
    select: { name: true },
  });
  return row?.name ?? null;
}

export interface NewIdentifier {
  kind: string;
  value: string;
  source: string;
}

/** Cria o instrumento com a primeira versão e os identificadores, numa transação. */
export async function createInstrument(params: {
  fields: InstrumentFields;
  fieldSources: Record<string, FieldSource>;
  identifiers: NewIdentifier[];
  validFrom: Date;
  by: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    if (params.fields.issuerCnpj) {
      await ensureIssuer(tx, params.fields.issuerCnpj, params.by, params.now);
    }
    const instrument = await tx.instrument.create({
      data: { createdBy: params.by },
      select: { id: true },
    });
    await tx.instrumentVersion.create({
      data: versionCreate(instrument.id, {
        data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
        validFrom: params.validFrom,
        validTo: null,
        knownFrom: params.now,
        knownTo: null,
      }),
    });
    if (params.identifiers.length > 0) {
      await tx.instrumentIdentifier.createMany({
        data: params.identifiers.map((identifier) => ({
          instrumentId: instrument.id,
          ...identifier,
          validFrom: params.validFrom,
          knownFrom: params.now,
          recordedBy: params.by,
        })),
      });
    }
    return instrument.id;
  });
}

/**
 * Grava a edição como um fato novo em `[validFrom, validTo)`: fecha o conhecimento das linhas
 * que se sobrepõem, reabre o que delas fica fora do trecho e insere a versão nova. Fecha junto
 * as pendências da fila que a edição resolveu.
 */
export async function recordVersion(params: {
  instrumentId: string;
  known: BitemporalRow<VersionData>[];
  fields: InstrumentFields;
  fieldSources: Record<string, FieldSource>;
  validFrom: Date;
  validTo: Date | null;
  by: string | null;
  now: Date;
  resolvedPendencies: string[];
}) {
  const plan = planRecordFact(params.known, {
    entityId: params.instrumentId,
    data: { ...params.fields, fieldSources: params.fieldSources, recordedBy: params.by },
    validFrom: params.validFrom,
    validTo: params.validTo,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    // O emissor apontado passa a existir em Emissores (sem nome, com pendência na fila).
    if (params.fields.issuerCnpj) {
      await ensureIssuer(tx, params.fields.issuerCnpj, params.by, params.now);
    }
    for (const closing of plan.closeKnowledge) {
      await tx.instrumentVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.instrumentVersion.createMany({
      data: plan.insert.map((row) => versionCreate(params.instrumentId, row)),
    });
    await closePendencies(
      tx,
      params.instrumentId,
      params.resolvedPendencies,
      params.by,
      params.now,
    );
  });
}

async function closePendencies(
  tx: Tx,
  subjectId: string,
  kinds: string[],
  by: string | null,
  now: Date,
) {
  if (kinds.length === 0) return;
  await closeWorkItems(tx, {
    origin: 'cadastro',
    subjectId,
    kinds,
    status: 'RESOLVED',
    comment: 'Resolvido no Cadastro.',
    actorId: by,
    now,
  });
}

export async function addIdentifier(params: {
  instrumentId: string;
  identifier: NewIdentifier;
  by: string | null;
  now: Date;
  resolvedPendencies: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.instrumentIdentifier.create({
      data: {
        instrumentId: params.instrumentId,
        ...params.identifier,
        validFrom: params.now,
        knownFrom: params.now,
        recordedBy: params.by,
      },
      select: { id: true },
    });
    await closePendencies(
      tx,
      params.instrumentId,
      params.resolvedPendencies,
      params.by,
      params.now,
    );
    return created.id;
  });
}

export async function findOpenIdentifier(id: string) {
  return prisma.instrumentIdentifier.findFirst({ where: { id, knownTo: null, validTo: null } });
}

/** Encerra a vigência do identificador: a linha antiga fica no histórico, fechada. */
export async function endIdentifier(id: string, by: string | null, now: Date) {
  await prisma.$transaction(async (tx) => {
    const row = await tx.instrumentIdentifier.update({
      where: { id },
      data: { knownTo: now },
    });
    await tx.instrumentIdentifier.create({
      data: {
        instrumentId: row.instrumentId,
        kind: row.kind,
        value: row.value,
        source: row.source,
        firstSeenOn: row.firstSeenOn,
        lastSeenOn: row.lastSeenOn,
        validFrom: row.validFrom,
        validTo: now,
        knownFrom: now,
        recordedBy: by,
      },
    });
  });
}

/** O histórico: toda linha de versão e de identificador, com quem registrou. */
export async function history(instrumentId: string) {
  const [versions, identifiers] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: { instrumentId },
      orderBy: [{ knownFrom: 'desc' }, { validFrom: 'desc' }],
    }),
    prisma.instrumentIdentifier.findMany({
      where: { instrumentId },
      orderBy: [{ knownFrom: 'desc' }, { kind: 'asc' }],
    }),
  ]);
  const people = await userNames([
    ...versions.map((v) => v.recordedBy),
    ...identifiers.map((i) => i.recordedBy),
  ]);
  return { versions, identifiers, people };
}

/** Os identificadores vigentes, com o id da linha (para encerrar). */
export async function openIdentifiers(instrumentId: string) {
  return prisma.instrumentIdentifier.findMany({
    where: { instrumentId, knownTo: null, validTo: null },
    select: { id: true, kind: true, value: true, source: true },
    orderBy: [{ kind: 'asc' }, { value: 'asc' }],
  });
}

/**
 * Onde o instrumento é usado: quantas linhas de cada lugar apontam para ele. Com `fundIds`, conta só
 * o que é desses fundos (escopo por gestora: a contagem por fundo é dado do fundo, não do cadastro
 * do instrumento); nulo = todos os fundos.
 */
export async function usageInFunds(instrumentId: string, fundIds: readonly string[] | null) {
  const inFunds = fundIds === null ? {} : { fundId: { in: [...fundIds] } };
  const where = { instrumentId, ...inFunds };
  const [adminLines, boletas, fundMovements, operations, committeeItems] = await Promise.all([
    prisma.adminPositionLine.count({
      where: { instrumentId, ...(fundIds === null ? {} : { position: inFunds }) },
    }),
    prisma.boleta.count({ where }),
    prisma.fundMovement.count({ where }),
    prisma.tradeOperation.count({ where }),
    prisma.committeeItem.count({
      where: { instrumentId, ...(fundIds === null ? {} : { minute: inFunds }) },
    }),
  ]);
  return { adminLines, boletas, fundMovements, operations, committeeItems };
}

/** O uso em todos os fundos: o que trava encerrar o cadastro e o que a união move. */
export async function usage(instrumentId: string) {
  return usageInFunds(instrumentId, null);
}

export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** Quem criou o instrumento (nulo = veio de carga ou de arquivo). */
export async function createdBy(id: string) {
  const row = await prisma.instrument.findUnique({ where: { id }, select: { createdBy: true } });
  return row?.createdBy ?? null;
}

/**
 * Encerra o cadastro agora: a vigência das versões e dos identificadores termina, e o que ele
 * foi até aqui continua consultável. É o "excluir" do cadastro criado à mão.
 */
export async function endInstrument(params: {
  instrumentId: string;
  known: BitemporalRow<VersionData>[];
  by: string | null;
  now: Date;
}) {
  const plan = planEndValidity(params.known, {
    entityId: params.instrumentId,
    validTo: params.now,
    knownAt: params.now,
  });
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.instrumentVersion.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    if (plan.insert.length > 0) {
      await tx.instrumentVersion.createMany({
        data: plan.insert.map((row) => versionCreate(params.instrumentId, row)),
      });
    }
    for (const row of await tx.instrumentIdentifier.findMany({
      where: { instrumentId: params.instrumentId, knownTo: null, validTo: null },
    })) {
      await tx.instrumentIdentifier.update({
        where: { id: row.id },
        data: { knownTo: params.now },
      });
      await tx.instrumentIdentifier.create({
        data: {
          instrumentId: row.instrumentId,
          kind: row.kind,
          value: row.value,
          source: row.source,
          firstSeenOn: row.firstSeenOn,
          lastSeenOn: row.lastSeenOn,
          validFrom: row.validFrom,
          validTo: params.now,
          knownFrom: params.now,
          recordedBy: params.by,
        },
      });
    }
    await closeWorkItems(tx, {
      origin: 'cadastro',
      subjectId: params.instrumentId,
      status: 'CANCELED',
      comment: 'O cadastro foi encerrado.',
      actorId: params.by,
      now: params.now,
    });
  });
}
/* ------------------------------------ união ------------------------------------ */

export async function findProposal(id: string) {
  return prisma.instrumentUnionProposal.findUnique({
    where: { id },
    include: { members: { select: { instrumentId: true, role: true } } },
  });
}

export async function rejectProposal(id: string, by: string | null, note: string, now: Date) {
  await prisma.$transaction(async (tx) => {
    await tx.instrumentUnionProposal.update({
      where: { id },
      data: { status: 'REJECTED', decidedBy: by, decidedAt: now, decisionNote: note },
    });
    await closeWorkItems(tx, {
      origin: 'cadastro',
      subjectId: id,
      kinds: ['uniao_a_decidir'],
      status: 'RESOLVED',
      comment: `Proposta rejeitada: ${note}`,
      actorId: by,
      now,
    });
  });
}

/** As uniões de que o instrumento participa (como origem ou como destino). */
export async function mergesOf(instrumentId: string) {
  return prisma.instrumentMerge.findMany({
    where: { OR: [{ originInstrumentId: instrumentId }, { targetInstrumentId: instrumentId }] },
    orderBy: { mergedAt: 'desc' },
  });
}

export async function findMerge(id: string) {
  return prisma.instrumentMerge.findUnique({ where: { id } });
}

/** A origem já saiu numa união que não foi desfeita? */
export async function activeMergeOfOrigin(originId: string) {
  return prisma.instrumentMerge.findFirst({
    where: { originInstrumentId: originId, undoneAt: null },
    select: { id: true },
  });
}

/** Quantas referências apontam para cada cadastro (o "antes" do pedido de união). */
export async function referenceCounts(instrumentIds: string[]) {
  const counts = new Map<string, number>();
  for (const id of instrumentIds) {
    const u = await usage(id);
    counts.set(id, u.adminLines + u.boletas + u.fundMovements + u.operations + u.committeeItems);
  }
  return counts;
}

async function repoint(tx: Tx, originId: string, targetId: string) {
  const where = { instrumentId: originId };
  const ids = async (rows: Promise<{ id: string }[]>) => (await rows).map((r) => r.id);
  const moved: Record<string, string[]> = {
    admin_position_lines: await ids(tx.adminPositionLine.findMany({ where, select: { id: true } })),
    boletas: await ids(tx.boleta.findMany({ where, select: { id: true } })),
    fund_movements: await ids(tx.fundMovement.findMany({ where, select: { id: true } })),
    trade_operations: await ids(tx.tradeOperation.findMany({ where, select: { id: true } })),
    committee_items: await ids(tx.committeeItem.findMany({ where, select: { id: true } })),
    instrument_classifications: [],
  };
  const data = { instrumentId: targetId };
  await tx.adminPositionLine.updateMany({ where, data });
  await tx.boleta.updateMany({ where, data });
  await tx.fundMovement.updateMany({ where, data });
  await tx.tradeOperation.updateMany({ where, data });
  await tx.committeeItem.updateMany({ where, data });

  // Classificação: o destino mantém as suas; só vem da origem o que ele não tem (um eixo sem
  // linha vigente).
  const targetAxes = new Set(
    (
      await tx.instrumentClassification.findMany({
        where: { instrumentId: targetId, endedOn: null },
        select: { axis: true },
      })
    ).map((c) => c.axis),
  );
  for (const row of await tx.instrumentClassification.findMany({
    where: { ...where, endedOn: null },
    select: { id: true, axis: true },
  })) {
    if (targetAxes.has(row.axis)) continue;
    await tx.instrumentClassification.update({ where: { id: row.id }, data });
    moved.instrument_classifications.push(row.id);
  }
  return moved;
}

async function mergeOne(
  tx: Tx,
  params: {
    originId: string;
    targetId: string;
    proposalId: string | null;
    reason: string;
    requestedBy: string | null;
    approvedBy: string | null;
    now: Date;
  },
) {
  const { originId, targetId, now } = params;
  const idWhere = (instrumentId: string) => ({ instrumentId, knownTo: null });
  const [originIdentifiers, targetIdentifiers] = await Promise.all([
    tx.instrumentIdentifier.findMany({ where: idWhere(originId) }),
    tx.instrumentIdentifier.findMany({ where: idWhere(targetId) }),
  ]);
  const ref = (i: { id: string; kind: string; value: string; source: string }) => ({
    rowId: i.id,
    kind: i.kind,
    value: i.value,
    source: i.source,
  });
  const plan = planIdentifierMove(originIdentifiers.map(ref), targetIdentifiers.map(ref));
  await tx.instrumentIdentifier.updateMany({ where: idWhere(originId), data: { knownTo: now } });
  const opened: string[] = [];
  const byId = new Map(originIdentifiers.map((i) => [i.id, i]));
  for (const moving of plan.move) {
    const source = byId.get(moving.rowId);
    if (!source) continue;
    const created = await tx.instrumentIdentifier.create({
      data: {
        instrumentId: targetId,
        kind: source.kind,
        value: source.value,
        source: source.source,
        firstSeenOn: source.firstSeenOn,
        lastSeenOn: source.lastSeenOn,
        validFrom: source.validFrom,
        validTo: source.validTo,
        knownFrom: now,
        recordedBy: params.approvedBy,
      },
      select: { id: true },
    });
    opened.push(created.id);
  }

  // A origem deixa de valer agora: o que ela foi até aqui continua consultável.
  const open = await tx.instrumentVersion.findMany({
    where: {
      instrumentId: originId,
      knownTo: null,
      OR: [{ validTo: null }, { validTo: { gt: now } }],
    },
  });
  const openedVersions: string[] = [];
  for (const version of open) {
    await tx.instrumentVersion.update({ where: { id: version.id }, data: { knownTo: now } });
    if (version.validFrom.getTime() >= now.getTime()) continue;
    const kept = await tx.instrumentVersion.create({
      data: versionCreate(originId, {
        ...toRow(version),
        validTo: now,
        knownFrom: now,
        knownTo: null,
      }),
      select: { id: true },
    });
    openedVersions.push(kept.id);
  }

  const record: MergeRecord = {
    closedIdentifierRows: originIdentifiers.map((i) => i.id),
    openedIdentifierRows: opened,
    closedVersionRows: open.map((v) => v.id),
    openedVersionRows: openedVersions,
    repointed: await repoint(tx, originId, targetId),
  };
  const merge = await tx.instrumentMerge.create({
    data: {
      originInstrumentId: originId,
      targetInstrumentId: targetId,
      proposalId: params.proposalId,
      reason: params.reason,
      requestedBy: params.requestedBy,
      approvedBy: params.approvedBy,
      mergedAt: now,
      moved: toJson(record),
    },
    select: { id: true },
  });
  return { mergeId: merge.id, record };
}

/**
 * Executa a união de um ou mais cadastros num destino, numa transação só: ou todos entram, ou
 * nenhum. Com proposta, ela fica aprovada e a pendência da fila fecha junto.
 */
export async function executeMerge(params: {
  originIds: string[];
  targetId: string;
  proposalId: string | null;
  reason: string;
  requestedBy: string | null;
  approvedBy: string | null;
  now: Date;
}) {
  return prisma.$transaction(
    async (tx) => {
      const merges = [];
      for (const originId of params.originIds) {
        merges.push(await mergeOne(tx, { ...params, originId }));
        await closeWorkItems(tx, {
          origin: 'cadastro',
          subjectId: originId,
          status: 'RESOLVED',
          comment: 'O cadastro foi unido a outro.',
          actorId: params.approvedBy,
          now: params.now,
        });
      }
      if (params.proposalId) {
        await tx.instrumentUnionProposal.update({
          where: { id: params.proposalId },
          data: {
            status: 'APPROVED',
            targetInstrumentId: params.targetId,
            decidedBy: params.approvedBy,
            decidedAt: params.now,
            decisionNote: params.reason,
          },
        });
        await closeWorkItems(tx, {
          origin: 'cadastro',
          subjectId: params.proposalId,
          kinds: ['uniao_a_decidir'],
          status: 'RESOLVED',
          comment: 'União aprovada e executada.',
          actorId: params.approvedBy,
          now: params.now,
        });
      }
      return merges;
    },
    { timeout: 60_000 },
  );
}

/**
 * Desfaz uma união: devolve à origem as referências que foram reapontadas (as que ainda estão
 * no destino), os identificadores e as versões, como se ela nunca tivesse saído. O que nasceu
 * no destino depois da união fica com ele.
 */
export async function undoMerge(params: {
  mergeId: string;
  record: MergeRecord;
  originId: string;
  targetId: string;
  reason: string;
  by: string | null;
  now: Date;
}) {
  const { record, originId, targetId, now } = params;
  await prisma.$transaction(
    async (tx) => {
      const back = (ids: string[]) => ({ id: { in: ids }, instrumentId: targetId });
      const data = { instrumentId: originId };
      const r = record.repointed;
      await tx.adminPositionLine.updateMany({ where: back(r.admin_position_lines ?? []), data });
      await tx.boleta.updateMany({ where: back(r.boletas ?? []), data });
      await tx.fundMovement.updateMany({ where: back(r.fund_movements ?? []), data });
      await tx.tradeOperation.updateMany({ where: back(r.trade_operations ?? []), data });
      await tx.committeeItem.updateMany({ where: back(r.committee_items ?? []), data });
      await tx.instrumentClassification.updateMany({
        where: back(r.instrument_classifications ?? []),
        data,
      });

      // Identificadores: saem do destino os que a união abriu; voltam à origem os que fechou.
      await tx.instrumentIdentifier.updateMany({
        where: { id: { in: record.openedIdentifierRows }, knownTo: null },
        data: { knownTo: now },
      });
      for (const row of await tx.instrumentIdentifier.findMany({
        where: { id: { in: record.closedIdentifierRows } },
      })) {
        await tx.instrumentIdentifier.create({
          data: {
            instrumentId: originId,
            kind: row.kind,
            value: row.value,
            source: row.source,
            firstSeenOn: row.firstSeenOn,
            lastSeenOn: row.lastSeenOn,
            validFrom: row.validFrom,
            validTo: row.validTo,
            knownFrom: now,
            recordedBy: params.by,
          },
        });
      }

      // Versões: fecha o trecho cortado e reabre as linhas como eram.
      await tx.instrumentVersion.updateMany({
        where: { id: { in: record.openedVersionRows }, knownTo: null },
        data: { knownTo: now },
      });
      for (const row of await tx.instrumentVersion.findMany({
        where: { id: { in: record.closedVersionRows } },
      })) {
        await tx.instrumentVersion.create({
          data: versionCreate(originId, { ...toRow(row), knownFrom: now, knownTo: null }),
        });
      }

      await tx.instrumentMerge.update({
        where: { id: params.mergeId },
        data: { undoneAt: now, undoneBy: params.by, undoReason: params.reason },
      });
    },
    { timeout: 60_000 },
  );
}
