import { prisma } from '@shared/database/prisma';

import type { IngestionFindingInput } from '../utils/fromIngestion';
import type { SubjectResolver } from '../utils/fromLoadReports';

/**
 * O que as regras acharam, lido das tabelas de quem achou (só leitura). A fila não importa
 * o código da ingestão nem do cadastro (módulo não importa módulo); ela lê o que eles
 * gravaram e converte com as funções de `utils/`.
 */

type StoredFinding = IngestionFindingInput['finding'];

const asFindings = (value: unknown): StoredFinding[] =>
  (Array.isArray(value) ? value : []).flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const f = raw as Record<string, unknown>;
    if (typeof f.code !== 'string' || typeof f.message !== 'string') return [];
    return [
      {
        code: f.code,
        severity: f.severity === 'aviso' ? 'aviso' : 'erro',
        path: typeof f.path === 'string' ? f.path : '/',
        message: f.message,
        ...(typeof f.value === 'string' ? { value: f.value } : {}),
        ...(f.details && typeof f.details === 'object'
          ? { details: f.details as Record<string, unknown> }
          : {}),
      } satisfies StoredFinding,
    ];
  });

/**
 * Os achados vigentes da ingestão: da última execução de cada arquivo (a recusada ou com
 * falha é pendência do arquivo) e das carteiras vigentes (a versão substituída não conta).
 */
export async function currentIngestionFindings(): Promise<IngestionFindingInput[]> {
  const files = await prisma.ingestionFile.findMany({
    select: {
      id: true,
      sha256: true,
      originalName: true,
      runs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: {
          status: true,
          findings: true,
          positions: {
            where: { knownTo: null },
            select: {
              id: true,
              fundId: true,
              fundCnpj: true,
              fileFundName: true,
              positionDate: true,
              findings: true,
            },
          },
        },
      },
    },
  });

  const inputs: IngestionFindingInput[] = [];
  for (const file of files) {
    const [run] = file.runs;
    if (!run) continue;
    const ref = { id: file.id, sha256: file.sha256, name: file.originalName };
    const refused = run.status === 'REFUSED' || run.status === 'FAILED';
    for (const finding of asFindings(run.findings)) {
      inputs.push({ file: ref, refused, finding });
    }
    for (const position of run.positions) {
      const positionRef = {
        id: position.id,
        fundId: position.fundId,
        fundCnpj: position.fundCnpj,
        positionDate: position.positionDate.toISOString().slice(0, 10),
        fundLabel: position.fileFundName ?? position.fundCnpj,
      };
      for (const finding of asFindings(position.findings)) {
        inputs.push({ file: ref, position: positionRef, finding });
      }
    }
  }
  return inputs;
}

/** Como achar no cadastro gravado a entidade de cada achado das cargas. */
export async function registrySubjects(): Promise<SubjectResolver> {
  const [instruments, funds, issuers] = await Promise.all([
    prisma.instrument.findMany({
      where: { legacyId: { not: null } },
      select: {
        id: true,
        legacyId: true,
        versions: {
          where: { knownTo: null },
          orderBy: { validFrom: 'desc' },
          take: 1,
          select: { name: true, issuerCnpj: true },
        },
        identifiers: {
          where: { kind: 'isin', knownTo: null, validTo: null },
          take: 1,
          select: { id: true },
        },
      },
    }),
    prisma.fund.findMany({
      select: {
        id: true,
        cnpj: true,
        versions: {
          where: { knownTo: null },
          orderBy: { validFrom: 'desc' },
          take: 1,
          select: {
            name: true,
            managerCnpj: true,
            managementFee: true,
            administrationFee: true,
            custodyFee: true,
            fieldSources: true,
          },
        },
        classes: {
          select: {
            id: true,
            legacyKey: true,
            versions: {
              where: { knownTo: null },
              orderBy: { validFrom: 'desc' },
              take: 1,
              select: { name: true, kindSource: true },
            },
          },
        },
      },
    }),
    prisma.issuer.findMany({
      select: {
        id: true,
        cnpj: true,
        versions: {
          where: { knownTo: null },
          orderBy: { validFrom: 'desc' },
          take: 1,
          select: { name: true },
        },
      },
    }),
  ]);

  return {
    instrumentByLegacyId: new Map(
      instruments.map((i) => [
        i.legacyId ?? '',
        {
          id: i.id,
          name: i.versions[0]?.name ?? i.legacyId ?? '',
          identified: Boolean(i.versions[0]?.issuerCnpj) || i.identifiers.length > 0,
        },
      ]),
    ),
    fundByCnpj: new Map(
      funds.map((f) => {
        const [version] = f.versions;
        const sources = (version?.fieldSources ?? {}) as Record<string, { fonte?: string }>;
        return [
          f.cnpj,
          {
            id: f.id,
            name: version?.name ?? f.cnpj,
            hasManager: Boolean(version?.managerCnpj),
            managerConfirmed: sources.manager?.fonte === 'manual',
            hasFees: [version?.managementFee, version?.administrationFee, version?.custodyFee].some(
              (fee) => fee !== null && fee !== undefined,
            ),
          },
        ];
      }),
    ),
    classByFundAndKey: new Map(
      funds.flatMap((f) =>
        f.classes.map((c) => [
          `${f.cnpj}|${c.legacyKey ?? ''}`,
          {
            id: c.id,
            name: c.versions[0]?.name ?? c.legacyKey ?? '',
            kindConfirmed: c.versions[0] ? c.versions[0].kindSource !== 'nome' : false,
          },
        ]),
      ),
    ),
    issuerByCnpj: new Map(
      issuers.map((i) => [i.cnpj, { id: i.id, name: i.versions[0]?.name ?? null }]),
    ),
  };
}

/** As propostas de união ainda sem decisão, com quantos cadastros entram nelas. */
export async function pendingUnionProposals() {
  const proposals = await prisma.instrumentUnionProposal.findMany({
    where: { status: 'PENDING' },
    select: {
      id: true,
      reason: true,
      members: { where: { role: 'MEMBER' }, select: { instrumentId: true } },
    },
  });
  return proposals.map((p) => ({ id: p.id, reason: p.reason, memberCount: p.members.length }));
}
