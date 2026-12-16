import { randomUUID } from 'node:crypto';

import { Prisma, type IngestionRunStatus } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { AppError } from '@shared/errors';

import type { IngestionFinding } from '../types/finding.types';
import type { PublishedMovement, PublishedPositionEvent } from '../types/movement.types';
import type { PositionDraft } from '../utils/positionDraft';

/** Vira JSON gravável (sem `undefined`, sem protótipo). */
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const nextDay = (iso: string): Date => new Date(day(iso).getTime() + 24 * 60 * 60 * 1000);

export async function findFileBySha(sha256: string) {
  return prisma.ingestionFile.findUnique({
    where: { sha256 },
    include: { runs: { orderBy: { startedAt: 'desc' }, take: 1 } },
  });
}

export async function findFileById(id: string) {
  return prisma.ingestionFile.findUnique({ where: { id } });
}

export async function createFile(data: {
  source: string;
  sha256: string;
  sizeBytes: number;
  originalName: string;
  contentType: string;
  storageKey: string;
  receivedBy: string | null;
}) {
  return prisma.ingestionFile.create({ data });
}

export async function createRun(data: {
  fileId: string;
  layout: string;
  parserVersion: string;
  trigger: 'envio' | 'reprocessamento' | 'gestao_diaria';
  requestedBy: string | null;
}) {
  return prisma.ingestionRun.create({
    data: { ...data, status: 'RUNNING', findings: [] },
  });
}

export async function finishRun(
  runId: string,
  result: { status: IngestionRunStatus; generator: string | null; findings: IngestionFinding[] },
) {
  return prisma.ingestionRun.update({
    where: { id: runId },
    data: {
      status: result.status,
      generator: result.generator,
      findings: toJson(result.findings),
      finishedAt: new Date(),
    },
  });
}

/** A carteira como linha da tabela (sem linhas e provisões). */
function positionRow(
  draft: PositionDraft,
  runId: string,
  recordedBy: string | null,
  known: { from: Date; to: Date | null },
) {
  const { header } = draft.block;
  return {
    runId,
    fundIndex: draft.fundIndex,
    fundCnpj: draft.fundCnpj,
    headerIsin: draft.headerIsin,
    positionDate: day(draft.positionDate),
    fundId: draft.fundId,
    classId: draft.classId,
    classMatch: draft.classMatch,
    status: draft.status,
    fileFundName: header.nome,
    fundTypeCode: header.tipofundo,
    administratorCnpj: header.cnpjadm,
    administratorName: header.nomeadm,
    managerCnpj: header.cnpjgestor,
    managerName: header.nomegestor,
    custodianCnpj: header.cnpjcustodiante,
    custodianName: header.nomecustodiante,
    anbimaCode: header.codanbid,
    quotaValue: header.valorcota,
    quotaCount: header.quantidade,
    netAssets: header.patliq,
    totalAssets: header.valorativos,
    receivables: header.valorreceber,
    payables: header.valorpagar,
    quotasToIssue: header.vlcotasemitir,
    quotasToRedeem: header.vlcotasresgatar,
    header: toJson(draft.block.headerFields),
    expenses: draft.block.expenses ? toJson(draft.block.expenses) : Prisma.JsonNull,
    otherExpenses: toJson(draft.block.otherExpenses),
    brokerage: toJson(draft.block.brokerage),
    reconciled: draft.reconciled,
    checks: toJson(draft.checks),
    findings: toJson(draft.findings),
    source: draft.provenance?.source ?? 'xml_anbima',
    reconstruction: draft.provenance?.reconstruction ?? false,
    legacyId: draft.provenance?.legacyId ?? null,
    legacyMeta: draft.provenance?.legacyMeta
      ? toJson(draft.provenance.legacyMeta)
      : Prisma.JsonNull,
    validFrom: day(draft.positionDate),
    validTo: nextDay(draft.positionDate),
    knownFrom: known.from,
    knownTo: known.to,
    recordedBy,
  };
}

const lineRows = (draft: PositionDraft) =>
  draft.lines.map((line) => ({
    lineOrder: line.order,
    block: line.block,
    code: line.code,
    isin: line.isin,
    description: line.description,
    issuerCnpj: line.issuerCnpj,
    indexer: line.indexer,
    maturity: line.maturity ? day(line.maturity) : null,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    marketValue: line.marketValue,
    notional: line.notional,
    operation: line.operation,
    provisionPct: line.provisionPct,
    riskLevel: line.riskLevel,
    exposure: line.exposure,
    instrumentId: line.instrumentId,
    fields: toJson(line.fields),
    repo: line.repo ? toJson(line.repo) : Prisma.JsonNull,
  }));

const provisionRows = (draft: PositionDraft) =>
  draft.provisions.map((provision, i) => ({
    provisionOrder: i + 1,
    code: provision.codprov,
    direction: provision.credeb,
    date: provision.dt ? day(provision.dt) : null,
    value: provision.valor,
  }));

export async function stageDailyPortfolio(input: {
  fileId: string;
  draft: PositionDraft;
  layout: string;
  parserVersion: string;
  generator: string | null;
  findings: IngestionFinding[];
  userId: string;
}) {
  const { draft } = input;
  if (!draft.fundId || !draft.classId) throw new Error('Carteira diária sem fundo ou subclasse.');
  const { fundId, classId } = draft;
  return prisma.$transaction(async (tx) => {
    const run = await tx.ingestionRun.create({
      data: {
        fileId: input.fileId,
        layout: input.layout,
        parserVersion: input.parserVersion,
        generator: input.generator,
        findings: toJson(input.findings),
        trigger: 'gestao_diaria',
        requestedBy: input.userId,
        status: 'DONE',
        finishedAt: new Date(),
      },
    });
    return tx.dailyPortfolioReview.create({
      data: {
        fundId,
        classId,
        positionDate: day(draft.positionDate),
        runId: run.id,
        input: toJson(draft),
        receivedBy: input.userId,
      },
    });
  });
}

/**
 * Publica a carteira em revisão no histórico oficial da subclasse. `publication` é o retrato do que
 * foi publicado (ajustes, consolidado, comparação e demonstrativo): fica guardado junto da revisão,
 * porque a carteira publicada pelo próprio analista não passa por um pedido de aprovação que
 * congele o que ele viu.
 */
export async function publishDailyPortfolio(
  id: string,
  draft: PositionDraft,
  approvedBy: string,
  now: Date,
  publication?: Record<string, unknown>,
  movements: PublishedMovement[] = [],
  events: PublishedPositionEvent[] = [],
  /** Publica de novo a carteira já publicada (ajuste do lote histórico): nasce uma versão nova. */
  reopen = false,
) {
  return prisma.$transaction(
    async (tx) => {
      const review = await tx.dailyPortfolioReview.findUniqueOrThrow({ where: { id } });
      if (review.publishedPositionId && !reopen) return review.publishedPositionId;
      if (review.voidedAt) {
        throw new AppError('Esta carteira foi anulada. Envie um novo XML.', 409, {
          code: 'REVISAO_ANULADA',
        });
      }
      const latest = await tx.dailyPortfolioReview.findFirst({
        where: { classId: review.classId, positionDate: review.positionDate, voidedAt: null },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      });
      if (latest?.id !== id) {
        throw new AppError('Um XML mais recente chegou. Revise a nova carteira.', 409, {
          code: 'XML_ATUALIZADO',
        });
      }
      await tx.adminPosition.updateMany({
        where: { ...seriesWhere(draft), knownTo: null },
        data: { knownTo: now },
      });
      const position = await tx.adminPosition.create({
        data: {
          ...positionRow(draft, review.runId, approvedBy, { from: now, to: null }),
          lines: { create: lineRows(draft) },
          provisions: { create: provisionRows(draft) },
        },
        select: { id: true },
      });
      for (const movement of movements) {
        let boletaId = movement.boletaId;
        if (boletaId) {
          const fulfilled = await tx.boleta.updateMany({
            where: { id: boletaId, status: 'registrada' },
            data: { status: 'cumprida' },
          });
          if (fulfilled.count !== 1) {
            throw new AppError('Uma boleta escolhida mudou. Atualize a comparação.', 409, {
              code: 'BOLETA_MUDOU',
            });
          }
        } else if (movement.newBoleta && movement.instrumentId) {
          const created = await tx.boleta.create({
            data: {
              fundId: review.fundId,
              classId: review.classId,
              kind: movement.kind,
              tradeDate: review.positionDate,
              instrumentId: movement.instrumentId,
              quantity: movement.quantity,
              unitPrice: movement.newBoleta.unitPrice,
              description: movement.newBoleta.description,
              source: 'leitura_do_xml',
              sourceRef: toJson({ carteira_id: position.id }),
              status: 'cumprida',
              recordedBy: approvedBy,
            },
            select: { id: true },
          });
          boletaId = created.id;
        }
        await tx.fundMovement.create({
          data: {
            fundId: review.fundId,
            classId: review.classId,
            instrumentId: movement.instrumentId,
            assetLabel: movement.assetLabel,
            kind: movement.kind,
            movementDate: review.positionDate,
            quantity: movement.quantity,
            unitPrice: movement.unitPrice,
            amount: movement.amount,
            origin: 'leitura_do_xml',
            boletaId,
            evidencePositionId: position.id,
            previousPositionId: movement.previousPositionId,
            suggestion: toJson(movement.suggestion),
            note: movement.note,
            recordedBy: approvedBy,
          },
        });
      }
      for (const event of events) {
        await tx.positionEvent.create({
          data: {
            fundId: review.fundId,
            classId: review.classId,
            instrumentId: event.instrumentId,
            assetLabel: event.assetLabel,
            kind: event.kind,
            eventDate: review.positionDate,
            quantityBefore: event.quantityBefore,
            quantityAfter: event.quantityAfter,
            factor: event.factor,
            amount: event.amount,
            note: event.note,
            evidencePositionId: position.id,
            previousPositionId: event.previousPositionId,
            suggestion: toJson(event.suggestion),
            recordedBy: approvedBy,
          },
        });
      }
      await tx.dailyPortfolioReview.update({
        where: { id },
        data: {
          publishedPositionId: position.id,
          publishedBy: approvedBy,
          publishedAt: now,
          ...(publication
            ? {
                input: toJson({
                  ...(review.input as Record<string, unknown>),
                  publicacao: publication,
                }),
              }
            : {}),
        },
      });
      return position.id;
    },
    { isolationLevel: 'Serializable', timeout: 60_000 },
  );
}

/** A série da carteira: mesma fonte, mesmo dia e mesma subclasse (ou o ISIN do header). */
const seriesWhere = (draft: PositionDraft): Prisma.AdminPositionWhereInput => ({
  fundCnpj: draft.fundCnpj,
  positionDate: day(draft.positionDate),
  source: draft.provenance?.source ?? 'xml_anbima',
  ...(draft.classId ? { classId: draft.classId } : { classId: null, headerIsin: draft.headerIsin }),
});

/**
 * Grava as carteiras de uma execução numa transação só (ADR 0004): para cada `<fundo>`,
 * fecha o conhecimento da versão vigente da mesma série (fonte, dia e subclasse, ou o ISIN do
 * header quando a subclasse não casou) e insere a nova, com linhas e provisões. Nada se apaga.
 * No fim, a execução é concluída com os achados do arquivo.
 */
export async function savePositions(params: {
  runId: string;
  drafts: PositionDraft[];
  now: Date;
  recordedBy: string | null;
  generator: string | null;
  fileFindings: IngestionFinding[];
}) {
  const { runId, drafts, now, recordedBy } = params;
  return prisma.$transaction(
    async (tx) => {
      let superseded = 0;
      for (const draft of drafts) {
        const closed = await tx.adminPosition.updateMany({
          where: { ...seriesWhere(draft), knownTo: null },
          data: { knownTo: now },
        });
        superseded += closed.count;
        await tx.adminPosition.create({
          data: {
            ...positionRow(draft, runId, recordedBy, { from: now, to: null }),
            lines: { create: lineRows(draft) },
            provisions: { create: provisionRows(draft) },
          },
        });
      }

      const run = await tx.ingestionRun.update({
        where: { id: runId },
        data: {
          status: 'DONE',
          generator: params.generator,
          findings: toJson(params.fileFindings),
          finishedAt: new Date(),
        },
      });
      return { run, superseded };
    },
    { timeout: 60_000 },
  );
}

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, i * size + size),
  );

/**
 * Grava a reconstrução de um arquivo do sistema anterior, em lote (são milhares de
 * carteiras). Idempotente pelo `legacy_id`: a carteira já gravada é pulada.
 *
 * Bitemporal: cada carteira entra sabida desde quando o sistema anterior a importou. Se a
 * série já tem uma versão vigente sabida depois disso (um XML lido agora), a reconstruída
 * entra já fechada, como versão anterior; senão, fecha a vigente e fica vigente.
 */
export async function saveReconstruction(params: {
  runId: string;
  drafts: PositionDraft[];
  recordedBy: string | null;
  fileFindings: IngestionFinding[];
  generator: string | null;
}) {
  const { runId, drafts, recordedBy } = params;
  return prisma.$transaction(
    async (tx) => {
      const legacyIds = drafts.flatMap((d) =>
        d.provenance?.legacyId ? [d.provenance.legacyId] : [],
      );
      const already = new Set(
        (
          await tx.adminPosition.findMany({
            where: { legacyId: { in: legacyIds } },
            select: { legacyId: true },
          })
        ).map((row) => row.legacyId),
      );
      const fresh = drafts.filter((d) => !already.has(d.provenance?.legacyId ?? null));

      const fundCnpjs = [...new Set(fresh.map((d) => d.fundCnpj))];
      const current = await tx.adminPosition.findMany({
        where: { fundCnpj: { in: fundCnpjs }, knownTo: null },
        select: {
          id: true,
          fundCnpj: true,
          positionDate: true,
          source: true,
          classId: true,
          headerIsin: true,
          knownFrom: true,
        },
      });
      const keyOf = (row: {
        fundCnpj: string;
        positionDate: Date | string;
        source: string;
        classId: string | null;
        headerIsin: string | null;
      }) =>
        [
          row.fundCnpj,
          typeof row.positionDate === 'string'
            ? row.positionDate
            : row.positionDate.toISOString().slice(0, 10),
          row.source,
          row.classId ?? `isin:${row.headerIsin ?? ''}`,
        ].join('|');
      const currentByKey = new Map(current.map((row) => [keyOf(row), row]));

      const positions: ReturnType<typeof positionRow>[] = [];
      const ids: string[] = [];
      const toClose: { id: string; knownTo: Date }[] = [];
      let insertedClosed = 0;
      for (const draft of fresh) {
        const knownFrom = draft.provenance?.knownFrom ?? new Date();
        const key = keyOf({
          fundCnpj: draft.fundCnpj,
          positionDate: draft.positionDate,
          source: draft.provenance?.source ?? 'xml_anbima',
          classId: draft.classId,
          headerIsin: draft.headerIsin,
        });
        const existing = currentByKey.get(key);
        let knownTo: Date | null = null;
        if (existing && existing.knownFrom > knownFrom) {
          knownTo = existing.knownFrom;
          insertedClosed += 1;
        } else if (existing) {
          toClose.push({ id: existing.id, knownTo: knownFrom });
        }
        const id = randomUUID();
        ids.push(id);
        positions.push({
          ...positionRow(draft, runId, recordedBy, { from: knownFrom, to: knownTo }),
        });
      }

      for (const close of toClose) {
        await tx.adminPosition.update({
          where: { id: close.id },
          data: { knownTo: close.knownTo },
        });
      }
      for (const part of chunk(
        positions.map((row, i) => ({ ...row, id: ids[i] })),
        500,
      )) {
        await tx.adminPosition.createMany({ data: part });
      }
      const lines = fresh.flatMap((draft, i) =>
        lineRows(draft).map((row) => ({ ...row, positionId: ids[i] })),
      );
      for (const part of chunk(lines, 2000)) {
        await tx.adminPositionLine.createMany({ data: part });
      }
      const provisions = fresh.flatMap((draft, i) =>
        provisionRows(draft).map((row) => ({ ...row, positionId: ids[i] })),
      );
      for (const part of chunk(provisions, 2000)) {
        await tx.adminPositionProvision.createMany({ data: part });
      }

      const run = await tx.ingestionRun.update({
        where: { id: runId },
        data: {
          status: 'DONE',
          generator: params.generator,
          findings: toJson(params.fileFindings),
          finishedAt: new Date(),
        },
      });
      return {
        run,
        inserted: fresh.length,
        skipped: drafts.length - fresh.length,
        superseded: toClose.length,
        insertedClosed,
        lines: lines.length,
      };
    },
    { timeout: 600_000 },
  );
}

/**
 * Os achados da última execução de cada arquivo (os do arquivo e os das carteiras vigentes):
 * é deles que sai a lista de arquivos a reler quando o cadastro ganha identificadores.
 */
export async function latestRunFindings() {
  const files = await prisma.ingestionFile.findMany({
    select: {
      id: true,
      source: true,
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: {
          findings: true,
          positions: { where: { knownTo: null }, select: { findings: true } },
        },
      },
    },
  });
  const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  return files.flatMap((file) => {
    const [run] = file.runs;
    if (!run) return [];
    return [
      {
        fileId: file.id,
        source: file.source,
        findings: [
          ...asList(run.findings),
          ...run.positions.flatMap((position) => asList(position.findings)),
        ],
      },
    ];
  });
}
