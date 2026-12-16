import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { StoredEvent } from '../utils/realEstateFlow';

/**
 * O que o módulo de imóveis lê: os imóveis do cadastro, o que a carteira conta deles (só leitura,
 * sem importar esses módulos) e os fatos do ciclo comercial, que só se acrescentam.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const knownAtFilter = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});
/* ------------------------------------ imóveis e carteira ------------------------------------ */

const REGISTRATION_SHAPE = /^[\d.\s/-]+$/;

/**
 * Os imóveis do cadastro hoje, com os campos da ficha (empreendimento, torre, unidade, cartório)
 * e a matrícula verdadeira. O identificador `matricula` com letras é o nome do bloco da memória
 * de cálculo, não uma matrícula.
 */
export async function realEstateProperties() {
  const versions = await prisma.instrumentVersion.findMany({
    where: { category: 'imovel', knownTo: null, validTo: null },
    select: {
      instrumentId: true,
      name: true,
      instrument: {
        select: {
          identifiers: { where: { kind: 'matricula', knownTo: null }, select: { value: true } },
          profiles: {
            where: { knownTo: null, validTo: null },
            orderBy: { validFrom: 'desc' },
            take: 1,
            select: { fields: true },
          },
        },
      },
    },
  });
  const text = (fields: Record<string, unknown>, key: string): string | null => {
    const value = fields[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
  };
  return versions.map((v) => {
    const fields = (v.instrument.profiles[0]?.fields ?? {}) as Record<string, unknown>;
    return {
      instrumentId: v.instrumentId,
      name: v.name,
      development: text(fields, 'empreendimento'),
      tower: text(fields, 'torre'),
      unit: text(fields, 'unidade'),
      registration:
        v.instrument.identifiers
          .map((i) => i.value)
          .find((value) => REGISTRATION_SHAPE.test(value)) ?? null,
      registry: text(fields, 'cartorio'),
    };
  });
}

/**
 * Cada aparição dos imóveis nas carteiras até o dia, e a data da última carteira de cada subclasse
 * (para saber se o imóvel ainda está nela).
 */
export async function propertyEntries(instrumentIds: string[], upTo: string, knownAt: Date) {
  if (instrumentIds.length === 0) return { entries: [], classLatest: new Map<string, string>() };
  const [lines, latest] = await Promise.all([
    prisma.adminPositionLine.findMany({
      where: {
        instrumentId: { in: instrumentIds },
        position: {
          classId: { not: null },
          positionDate: { lte: day(upTo) },
          ...knownAtFilter(knownAt),
        },
      },
      select: {
        instrumentId: true,
        marketValue: true,
        exposure: true,
        position: { select: { fundId: true, classId: true, positionDate: true } },
      },
    }),
    prisma.adminPosition.findMany({
      where: {
        classId: { not: null },
        positionDate: { lte: day(upTo) },
        ...knownAtFilter(knownAt),
      },
      orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }],
      distinct: ['classId'],
      select: { classId: true, positionDate: true },
    }),
  ]);
  return {
    entries: lines.flatMap((line) =>
      line.instrumentId && line.position.fundId && line.position.classId
        ? [
            {
              instrumentId: line.instrumentId,
              fundId: line.position.fundId,
              classId: line.position.classId,
              date: iso(line.position.positionDate),
              value: Number(line.marketValue.toString()),
              exposure: line.exposure,
            },
          ]
        : [],
    ),
    classLatest: new Map(
      latest.flatMap((p) => (p.classId ? [[p.classId, iso(p.positionDate)] as const] : [])),
    ),
  };
}

/* ------------------------------------ fatos do ciclo comercial ------------------------------------ */

type EventRow = {
  id: string;
  instrumentId: string;
  kind: string;
  proposalId: string | null;
  occurredOn: Date | null;
  data: unknown;
  reversesId: string | null;
  recordedAt: Date;
  recordedBy: string | null;
  requestedBy: string | null;
  approvedBy: string | null;
};

const toStored = (row: EventRow): StoredEvent => ({
  id: row.id,
  instrumentId: row.instrumentId,
  kind: row.kind as StoredEvent['kind'],
  proposalId: row.proposalId,
  occurredOn: row.occurredOn ? iso(row.occurredOn) : null,
  data: (row.data ?? {}) as Record<string, unknown>,
  reversesId: row.reversesId,
  recordedAt: row.recordedAt.toISOString(),
  recordedBy: row.recordedBy,
  requestedBy: row.requestedBy,
  approvedBy: row.approvedBy,
});

/** Os fatos de um imóvel, ou de todos, do mais antigo ao mais novo (até `knownAt`). */
export async function eventsOf(instrumentId: string | null, knownAt: Date): Promise<StoredEvent[]> {
  const rows = await prisma.realEstateEvent.findMany({
    where: { ...(instrumentId ? { instrumentId } : {}), recordedAt: { lte: knownAt } },
    orderBy: { recordedAt: 'asc' },
  });
  return rows.map(toStored);
}

export async function findEvent(id: string): Promise<StoredEvent | null> {
  const row = await prisma.realEstateEvent.findUnique({ where: { id } });
  return row ? toStored(row) : null;
}

export interface NewEvent {
  instrumentId: string;
  kind: StoredEvent['kind'];
  proposalId?: string | null;
  occurredOn?: string | null;
  data?: Record<string, unknown>;
  reversesId?: string | null;
  requestedBy?: string | null;
  approvedBy?: string | null;
  recordedBy: string | null;
}

const toCreate = (event: NewEvent): Prisma.RealEstateEventUncheckedCreateInput => ({
  instrumentId: event.instrumentId,
  kind: event.kind,
  proposalId: event.proposalId ?? null,
  occurredOn: event.occurredOn ? day(event.occurredOn) : null,
  data: (event.data ?? {}) as Prisma.InputJsonValue,
  reversesId: event.reversesId ?? null,
  requestedBy: event.requestedBy ?? null,
  approvedBy: event.approvedBy ?? null,
  recordedBy: event.recordedBy,
});

/** Grava os fatos juntos: ou entram todos, ou nenhum (a aprovação recusa as outras na mesma vez). */
export async function createEvents(events: NewEvent[]): Promise<string[]> {
  return prisma
    .$transaction(
      events.map((event) =>
        prisma.realEstateEvent.create({ data: toCreate(event), select: { id: true } }),
      ),
    )
    .then((rows) => rows.map((r) => r.id));
}

/** O imóvel existe no cadastro como categoria `imovel`? Devolve o nome. */
export async function propertyName(instrumentId: string): Promise<string | null> {
  const version = await prisma.instrumentVersion.findFirst({
    where: { instrumentId, category: 'imovel', knownTo: null, validTo: null },
    select: { name: true },
  });
  return version?.name ?? null;
}

/** Os nomes das pessoas, para a linha do tempo dizer quem fez. */
export async function userNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (wanted.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(users.map((u) => [u.id, u.name]));
}

/** O imóvel a que uma proposta pertence (o fato de criação a prende a ele). */
export async function proposalOwner(proposalId: string): Promise<string | null> {
  const row = await prisma.realEstateEvent.findFirst({
    where: { proposalId, kind: 'proposta_criada' },
    select: { instrumentId: true },
  });
  return row?.instrumentId ?? null;
}

/** Os nomes dos fundos, como o cadastro os conhece hoje. */
export async function fundNames(fundIds: string[]) {
  const funds =
    fundIds.length === 0
      ? []
      : await prisma.fundVersion.findMany({
          where: { fundId: { in: fundIds }, knownTo: null, validTo: null },
          select: { fundId: true, name: true },
        });
  return { funds: new Map(funds.map((f) => [f.fundId, f.name])) };
}
