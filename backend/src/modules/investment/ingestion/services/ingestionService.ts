import type { AsOf } from '@shared/database/bitemporal';
import { domainEvents } from '@shared/events/domainEvents';
import { AppError } from '@shared/errors';
import {
  rawFileKey,
  rawFileStore,
  sha256Hex,
  type RawFileStore,
} from '@shared/storage/rawFileStore';

import * as repository from '../repositories/ingestionRepository';
import { loadRegistrySnapshot } from '../repositories/registryReadRepository';
import type { AnbimaFundBlock } from '../types/anbima.types';
import type { IngestionFinding } from '../types/finding.types';
import type { PositionCheck } from '../utils/anbima/checks';
import { decodeAnbimaFile } from '../utils/anbima/decode';
import {
  ANBIMA_LAYOUT,
  ANBIMA_SOURCE,
  DAILY_XML_SOURCE,
  PARSER_VERSION,
} from '../utils/anbima/layout';
import { parseAnbimaFile, type ParsedFund } from '../utils/anbima/parser';
import { buildLegacyDraft } from '../utils/legacy/legacyDraft';
import {
  LEGACY_LAYOUT,
  LEGACY_LAYOUT_VERSION,
  LEGACY_PARSER_VERSION,
  LEGACY_SOURCE,
  parseLegacyExport,
} from '../utils/legacy/legacyExport';
import {
  buildPositionDraft,
  type PositionDraft,
  type RegistrySnapshot,
} from '../utils/positionDraft';

/**
 * O pipeline do XML ANBIMA (ADR 0007): receber → guardar o bruto com hash → ler com o leitor
 * versionado → normalizar → conferir → casar com o cadastro → gravar a carteira do
 * administrador (ABOR).
 *
 * - O mesmo arquivo (mesmo hash) não é lido de novo: devolve a execução que já existe.
 * - O que não fecha fica gravado como achado, na execução ou na carteira, e vira pendência;
 *   nunca é erro na tela nem dado descartado.
 * - Reprocessar é ler de novo o mesmo bruto, com o leitor e o cadastro de agora.
 *
 * Por ora roda dentro da requisição: a fila assíncrona (ADR 0007) entra quando a
 * infraestrutura de filas existir.
 */

export interface IngestionDeps {
  store: RawFileStore;
  repo: Pick<
    typeof repository,
    | 'findFileBySha'
    | 'findFileById'
    | 'createFile'
    | 'createRun'
    | 'finishRun'
    | 'savePositions'
    | 'saveReconstruction'
  >;
  loadRegistry: (asOf: AsOf) => Promise<RegistrySnapshot>;
  now: () => Date;
  /** Avisa os outros módulos (a fila de pendências) que a execução terminou. */
  notify: (payload: { runId: string; fileId: string }) => Promise<void>;
}

const defaultDeps: IngestionDeps = {
  store: rawFileStore,
  repo: repository,
  loadRegistry: loadRegistrySnapshot,
  now: () => new Date(),
  notify: (payload) => domainEvents.emit('ingestao.execucao_concluida', payload),
};

export interface PositionSummary {
  fundIndex: number;
  fundCnpj: string;
  fundName: string | null;
  headerIsin: string | null;
  positionDate: string;
  status: 'publicada' | 'pendente';
  classMatch: string;
  reconciled: boolean;
  checks: PositionCheck[];
  lines: number;
  findings: IngestionFinding[];
}

export interface IngestionSummary {
  fileId: string;
  sha256: string;
  /** O mesmo conteúdo já tinha sido recebido: nada foi lido de novo. */
  duplicate: boolean;
  runId: string | null;
  runStatus: string | null;
  /** Achados do arquivo inteiro (leiaute, `<fundo>` sem header). */
  fileFindings: IngestionFinding[];
  positions: PositionSummary[];
  /** Versões anteriores do mesmo dia cujo conhecimento foi fechado. */
  superseded: number;
}

const summarize = (draft: PositionDraft): PositionSummary => ({
  fundIndex: draft.fundIndex,
  fundCnpj: draft.fundCnpj,
  fundName: draft.block.header.nome,
  headerIsin: draft.headerIsin,
  positionDate: draft.positionDate,
  status: draft.status,
  classMatch: draft.classMatch,
  reconciled: draft.reconciled,
  checks: draft.checks,
  lines: draft.lines.length,
  findings: draft.findings,
});

async function runPipeline(
  file: { id: string; sha256: string },
  bytes: Buffer,
  trigger: 'envio' | 'reprocessamento',
  userId: string | null,
  deps: IngestionDeps,
): Promise<IngestionSummary> {
  let runId: string | null = null;
  try {
    const summary = await readAndSave(file, bytes, trigger, userId, deps, (id) => {
      runId = id;
    });
    return summary;
  } finally {
    if (runId) await deps.notify({ runId, fileId: file.id });
  }
}

async function readAndSave(
  file: { id: string; sha256: string },
  bytes: Buffer,
  trigger: 'envio' | 'reprocessamento',
  userId: string | null,
  deps: IngestionDeps,
  onRun: (runId: string) => void,
): Promise<IngestionSummary> {
  const run = await deps.repo.createRun({
    fileId: file.id,
    layout: ANBIMA_LAYOUT,
    parserVersion: PARSER_VERSION,
    trigger,
    requestedBy: userId,
  });
  onRun(run.id);
  const base = { fileId: file.id, sha256: file.sha256, duplicate: false, runId: run.id };

  try {
    const parsed = parseAnbimaFile(decodeAnbimaFile(bytes));
    if (parsed.status === 'recusado') {
      await deps.repo.finishRun(run.id, {
        status: 'REFUSED',
        generator: parsed.generator,
        findings: parsed.findings,
      });
      return {
        ...base,
        runStatus: 'REFUSED',
        fileFindings: parsed.findings,
        positions: [],
        superseded: 0,
      };
    }

    const now = deps.now();
    const registry = await deps.loadRegistry({ validAt: now, knownAt: now });
    const readable = parsed.funds.filter(
      (fund): fund is ParsedFund & { block: AnbimaFundBlock } => fund.block !== null,
    );
    // `<fundo>` sem header utilizável não vira carteira: os achados dele ficam na execução.
    const fileFindings = parsed.funds
      .filter((fund) => fund.block === null)
      .flatMap((fund) => fund.findings);
    const drafts = readable.map((fund) => buildPositionDraft(fund, registry));

    const { superseded } = await deps.repo.savePositions({
      runId: run.id,
      drafts,
      now,
      recordedBy: userId,
      generator: parsed.generator,
      fileFindings,
    });
    return {
      ...base,
      runStatus: 'DONE',
      fileFindings,
      positions: drafts.map(summarize),
      superseded,
    };
  } catch (error) {
    const finding: IngestionFinding = {
      code: 'falha_tecnica',
      severity: 'erro',
      path: '/',
      message:
        'A execução falhou por um problema técnico; o arquivo bruto está guardado e pode ser reprocessado.',
    };
    await deps.repo.finishRun(run.id, { status: 'FAILED', generator: null, findings: [finding] });
    throw error;
  }
}

/** Recebe um arquivo enviado: guarda o bruto e roda o pipeline, salvo se já foi recebido. */
export async function receiveAnbimaFile(
  input: { bytes: Buffer; originalName: string; contentType: string; userId: string | null },
  deps: IngestionDeps = defaultDeps,
): Promise<IngestionSummary> {
  if (input.bytes.length === 0) {
    throw new AppError('O arquivo está vazio.', 400, { code: 'ARQUIVO_VAZIO' });
  }
  const sha256 = sha256Hex(input.bytes);
  const existing = await deps.repo.findFileBySha(sha256);
  if (existing) {
    const [lastRun] = existing.runs;
    return {
      fileId: existing.id,
      sha256,
      duplicate: true,
      runId: lastRun?.id ?? null,
      runStatus: lastRun?.status ?? null,
      fileFindings: [],
      positions: [],
      superseded: 0,
    };
  }

  const storageKey = rawFileKey(ANBIMA_SOURCE, sha256);
  await deps.store.put({ key: storageKey, bytes: input.bytes, contentType: input.contentType });
  const file = await deps.repo.createFile({
    source: ANBIMA_SOURCE,
    sha256,
    sizeBytes: input.bytes.length,
    originalName: input.originalName,
    contentType: input.contentType,
    storageKey,
    receivedBy: input.userId,
  });
  return runPipeline(file, input.bytes, 'envio', input.userId, deps);
}

export interface IngestionPreview {
  sha256: string;
  sizeBytes: number;
  /** O mesmo conteúdo já foi recebido: confirmar não lê de novo. */
  alreadyReceived: { fileId: string; originalName: string } | null;
  status: 'lido' | 'recusado';
  generator: string | null;
  fileFindings: IngestionFinding[];
  positions: PositionSummary[];
}

/**
 * Prévia do fluxo "Enviar arquivo": lê e casa com o cadastro, sem guardar nada. O que a
 * pessoa vê aqui é o que a execução gravaria se o arquivo fosse confirmado agora.
 */
export async function previewAnbimaFile(
  bytes: Buffer,
  deps: IngestionDeps = defaultDeps,
): Promise<IngestionPreview> {
  if (bytes.length === 0) {
    throw new AppError('O arquivo está vazio.', 400, { code: 'ARQUIVO_VAZIO' });
  }
  const sha256 = sha256Hex(bytes);
  const existing = await deps.repo.findFileBySha(sha256);
  const base = {
    sha256,
    sizeBytes: bytes.length,
    alreadyReceived: existing ? { fileId: existing.id, originalName: existing.originalName } : null,
  };

  const parsed = parseAnbimaFile(decodeAnbimaFile(bytes));
  if (parsed.status === 'recusado') {
    return {
      ...base,
      status: 'recusado',
      generator: parsed.generator,
      fileFindings: parsed.findings,
      positions: [],
    };
  }
  const now = deps.now();
  const registry = await deps.loadRegistry({ validAt: now, knownAt: now });
  const drafts = parsed.funds
    .filter((fund): fund is ParsedFund & { block: AnbimaFundBlock } => fund.block !== null)
    .map((fund) => buildPositionDraft(fund, registry));
  return {
    ...base,
    status: 'lido',
    generator: parsed.generator,
    fileFindings: parsed.funds.filter((fund) => fund.block === null).flatMap((f) => f.findings),
    positions: drafts.map(summarize),
  };
}

/** Lê de novo um bruto já guardado (depois de corrigir o cadastro ou o leitor). */
export async function reprocessFile(
  fileId: string,
  userId: string | null,
  deps: IngestionDeps = defaultDeps,
): Promise<IngestionSummary> {
  const file = await deps.repo.findFileById(fileId);
  if (!file) {
    throw new AppError('Arquivo não encontrado.', 404, { code: 'ARQUIVO_NAO_ENCONTRADO' });
  }
  if (file.source === DAILY_XML_SOURCE) {
    throw new AppError('Reenvie este XML pela Gestão Diária para revisar o dia.', 409, {
      code: 'XML_GESTAO_DIARIA',
    });
  }
  const bytes = await deps.store.get(file.storageKey);
  if (sha256Hex(bytes) !== file.sha256) {
    throw new AppError('O arquivo bruto guardado não confere com o hash registrado.', 500, {
      code: 'BRUTO_DIVERGENTE',
    });
  }
  return runPipeline(file, bytes, 'reprocessamento', userId, deps);
}

export interface ReconstructionSummary {
  fileId: string;
  sha256: string;
  duplicate: boolean;
  runId: string | null;
  runStatus: string | null;
  fileFindings: IngestionFinding[];
  portfolios: number;
  inserted: number;
  skipped: number;
  superseded: number;
  insertedClosed: number;
  lines: number;
  pending: number;
}

/**
 * Recebe um arquivo da exportação do sistema anterior (`sistema-asset.carteiras` v1) e grava
 * as carteiras como reconstrução (pacote carteiras-reconstrucao). O arquivo é o bruto da
 * fonte `sistema_anterior`, guardado pelo hash; `expectedSha256` (do manifesto) recusa o
 * arquivo que não é o exportado.
 */
export async function receiveLegacyExportFile(
  input: {
    bytes: Buffer;
    originalName: string;
    userId: string | null;
    expectedSha256?: string;
  },
  deps: IngestionDeps = defaultDeps,
): Promise<ReconstructionSummary> {
  const sha256 = sha256Hex(input.bytes);
  if (input.expectedSha256 && input.expectedSha256 !== sha256) {
    throw new AppError('O arquivo não confere com o sha256 do manifesto da exportação.', 400, {
      code: 'BRUTO_DIVERGENTE',
    });
  }
  const empty = {
    portfolios: 0,
    inserted: 0,
    skipped: 0,
    superseded: 0,
    insertedClosed: 0,
    lines: 0,
    pending: 0,
  };
  const existing = await deps.repo.findFileBySha(sha256);
  if (existing) {
    const [lastRun] = existing.runs;
    return {
      fileId: existing.id,
      sha256,
      duplicate: true,
      runId: lastRun?.id ?? null,
      runStatus: lastRun?.status ?? null,
      fileFindings: [],
      ...empty,
    };
  }

  const storageKey = rawFileKey(LEGACY_SOURCE, sha256);
  await deps.store.put({
    key: storageKey,
    bytes: input.bytes,
    contentType: 'application/x-ndjson',
  });
  const file = await deps.repo.createFile({
    source: LEGACY_SOURCE,
    sha256,
    sizeBytes: input.bytes.length,
    originalName: input.originalName,
    contentType: 'application/x-ndjson',
    storageKey,
    receivedBy: input.userId,
  });
  const run = await deps.repo.createRun({
    fileId: file.id,
    layout: `${LEGACY_LAYOUT} v${LEGACY_LAYOUT_VERSION}`,
    parserVersion: LEGACY_PARSER_VERSION,
    trigger: 'envio',
    requestedBy: input.userId,
  });
  const base = { fileId: file.id, sha256, duplicate: false, runId: run.id };

  try {
    const parsed = parseLegacyExport(input.bytes.toString('utf8'));
    if (parsed.status === 'recusado') {
      await deps.repo.finishRun(run.id, {
        status: 'REFUSED',
        generator: null,
        findings: parsed.findings,
      });
      return { ...base, runStatus: 'REFUSED', fileFindings: parsed.findings, ...empty };
    }
    const now = deps.now();
    const registry = await deps.loadRegistry({ validAt: now, knownAt: now });
    const drafts = parsed.portfolios.map((portfolio, i) =>
      buildLegacyDraft(portfolio, registry, i + 1),
    );
    const generator = `Sistema Asset · exportação de ${parsed.generatedAt}`;
    const saved = await deps.repo.saveReconstruction({
      runId: run.id,
      drafts,
      recordedBy: input.userId,
      fileFindings: parsed.findings,
      generator,
    });
    return {
      ...base,
      runStatus: 'DONE',
      fileFindings: parsed.findings,
      portfolios: drafts.length,
      inserted: saved.inserted,
      skipped: saved.skipped,
      superseded: saved.superseded,
      insertedClosed: saved.insertedClosed,
      lines: saved.lines,
      pending: drafts.filter((d) => d.status === 'pendente').length,
    };
  } catch (error) {
    await deps.repo.finishRun(run.id, {
      status: 'FAILED',
      generator: null,
      findings: [
        {
          code: 'falha_tecnica',
          severity: 'erro',
          path: '/',
          message:
            'A carga falhou por um problema técnico; o arquivo bruto está guardado e pode ser reprocessado.',
        },
      ],
    });
    throw error;
  } finally {
    await deps.notify({ runId: run.id, fileId: file.id });
  }
}
