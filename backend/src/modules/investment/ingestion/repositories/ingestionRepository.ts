import { Prisma, type IngestionRunStatus } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { IngestionFinding } from '../types/finding.types';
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
  trigger: 'envio' | 'reprocessamento';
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

/**
 * Grava as carteiras de uma execução numa transação só (ADR 0004): para cada `<fundo>`,
 * fecha o conhecimento da versão vigente do mesmo dia e da mesma classe (ou do mesmo ISIN de
 * header, quando a classe não casou) e insere a nova, com linhas e provisões. Nada se apaga.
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
        const sameSeries: Prisma.AdminPositionWhereInput = draft.classId
          ? { classId: draft.classId }
          : { classId: null, headerIsin: draft.headerIsin };
        const closed = await tx.adminPosition.updateMany({
          where: {
            fundCnpj: draft.fundCnpj,
            positionDate: day(draft.positionDate),
            knownTo: null,
            ...sameSeries,
          },
          data: { knownTo: now },
        });
        superseded += closed.count;

        const { header } = draft.block;
        await tx.adminPosition.create({
          data: {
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
            validFrom: day(draft.positionDate),
            validTo: nextDay(draft.positionDate),
            knownFrom: now,
            recordedBy,
            lines: {
              create: draft.lines.map((line) => ({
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
              })),
            },
            provisions: {
              create: draft.provisions.map((provision, i) => ({
                provisionOrder: i + 1,
                code: provision.codprov,
                direction: provision.credeb,
                date: provision.dt ? day(provision.dt) : null,
                value: provision.valor,
              })),
            },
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
