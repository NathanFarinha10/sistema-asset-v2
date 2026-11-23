import { isDeepStrictEqual } from 'node:util';

import { projectDailyPortfolio } from '@modules/investment/ledger/routes';
import {
  compareDailyPortfolios,
  DAILY_COMPARISON_POLICY,
} from '@modules/investment/reconciliation/routes';
import { openApprovalRequest } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { matchLine } from '@shared/domain/identity';
import { AppError } from '@shared/errors';
import { domainEvents } from '@shared/events/domainEvents';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as daily from '../repositories/dailyPortfolioRepository';
import * as ingestion from '../repositories/ingestionRepository';
import { loadRegistrySnapshot } from '../repositories/registryReadRepository';
import type { AnbimaLineBlock } from '../types/anbima.types';
import { dailySubmissionSchema, type DailySubmission } from '../schemas/dailyPortfolioSchemas';
import type { IngestionFinding } from '../types/finding.types';
import { decodeAnbimaFile } from '../utils/anbima/decode';
import { ANBIMA_LAYOUT, DAILY_XML_SOURCE, PARSER_VERSION } from '../utils/anbima/layout';
import { parseAnbimaFile } from '../utils/anbima/parser';
import {
  consolidateDailyPortfolio,
  DAILY_CONSOLIDATION_VERSION,
} from '../utils/dailyConsolidation';
import {
  ASSET_CLASS_OF,
  buildPositionDraft,
  type LineDraft,
  type PositionDraft,
  type RegistrySnapshot,
} from '../utils/positionDraft';

const approvalKind = 'publicacao_de_carteira';
const voidApprovalKind = 'anulacao_de_carteira';
const iso = (date: Date) => date.toISOString().slice(0, 10);
const dayLink = (classId: string, date: string) =>
  `/operacao/carteiras/gestao-diaria?classe=${classId}&dia=${date}`;

function reject(message: string, code: string, status = 422): never {
  throw new AppError(message, status, { code });
}

function assertDate(date: string, now: Date) {
  if (date > dayInSaoPaulo(now)) reject('Escolha uma data até hoje.', 'DATA_FUTURA');
}

export async function dailyQueue(now = new Date()) {
  const today = dayInSaoPaulo(now);
  const [classes, reviews, history] = await Promise.all([
    daily.listDailyClasses(),
    daily.recentReviews(),
    daily.latestHistoryDates(),
  ]);
  const baseline = new Map(
    history.flatMap((row) =>
      row._max.positionDate ? [[row.classId, iso(row._max.positionDate)] as const] : [],
    ),
  );
  const byClass = new Map<string, typeof reviews>();
  for (const review of reviews) {
    const rows = byClass.get(review.classId) ?? [];
    rows.push(review);
    byClass.set(review.classId, rows);
  }
  return {
    hoje: today,
    classes: classes.map(({ classId, name, fundClass }) => {
      const last = fundClass.adminPositions[0];
      const classReviews = byClass.get(classId) ?? [];
      const pending = new Set(
        classReviews.filter((row) => !row.publishedAt).map((row) => iso(row.positionDate)),
      );
      const published = new Set(
        classReviews.filter((row) => row.publishedAt).map((row) => iso(row.positionDate)),
      );
      const start =
        baseline.get(classId) ?? classReviews.map((row) => iso(row.positionDate)).sort()[0];
      if (start) {
        for (let date = addBusinessDays(start, 1); date <= today; date = addBusinessDays(date, 1)) {
          if (!published.has(date)) pending.add(date);
        }
      }
      return {
        id: classId,
        classe: name,
        fundo_id: fundClass.fundId,
        fundo: fundClass.fund.versions[0]?.name ?? name,
        ultima_publicada: last ? iso(last.positionDate) : null,
        pendentes: [...pending].sort(),
      };
    }),
  };
}

async function storeDailyFile(input: { file: Express.Multer.File; userId: string }) {
  const hash = sha256Hex(input.file.buffer);
  let file = await ingestion.findFileBySha(hash);
  if (!file) {
    const storageKey = rawFileKey(DAILY_XML_SOURCE, hash);
    await rawFileStore.put({
      key: storageKey,
      bytes: input.file.buffer,
      contentType: 'application/xml',
    });
    file = await ingestion.findFileBySha(hash);
    if (!file) {
      await ingestion.createFile({
        source: DAILY_XML_SOURCE,
        sha256: hash,
        sizeBytes: input.file.size,
        originalName: input.file.originalname,
        contentType: 'application/xml',
        storageKey,
        receivedBy: input.userId,
      });
      file = await ingestion.findFileBySha(hash);
    }
  }
  if (!file) throw new Error('Arquivo recebido sem registro de ingestão.');
  return file;
}

async function archiveRefusal(
  fileId: string,
  userId: string,
  findings: IngestionFinding[],
  generator: string | null,
) {
  const run = await ingestion.createRun({
    fileId,
    layout: ANBIMA_LAYOUT,
    parserVersion: PARSER_VERSION,
    trigger: 'gestao_diaria',
    requestedBy: userId,
  });
  await ingestion.finishRun(run.id, { status: 'REFUSED', findings, generator });
  await domainEvents.emit('ingestao.execucao_concluida', { runId: run.id, fileId });
}

export async function stageDailyXml(
  input: { classId: string; date: string; file: Express.Multer.File; userId: string },
  now = new Date(),
) {
  assertDate(input.date, now);
  const file = await storeDailyFile(input);
  const parsed = parseAnbimaFile(decodeAnbimaFile(input.file.buffer));
  if (parsed.status === 'recusado') {
    await archiveRefusal(file.id, input.userId, parsed.findings, parsed.generator);
    reject(
      parsed.findings.map((finding) => finding.message).join(' ') || 'O arquivo XML foi recusado.',
      'XML_RECUSADO',
    );
  }
  const registry = await loadRegistrySnapshot({ validAt: now, knownAt: now });
  const matching = parsed.funds.flatMap((fund) => {
    if (!fund.block || fund.block.header.dtposicao !== input.date) return [];
    const draft = buildPositionDraft({ ...fund, block: fund.block }, registry);
    return draft.classId === input.classId ? [draft] : [];
  });
  const [draft] = matching;
  if (matching.length !== 1 || draft.status === 'pendente') {
    const message =
      matching.length !== 1
        ? 'O XML precisa conter uma carteira identificada para a classe e a data selecionadas.'
        : 'Há dados de leitura ou cadastro pendentes. Corrija-os e envie o XML novamente.';
    const findings: IngestionFinding[] = [
      ...(draft?.findings ?? []),
      { code: 'xml_fora_do_contexto', severity: 'erro', path: '/', message },
    ];
    await archiveRefusal(file.id, input.userId, findings, parsed.generator);
    reject(message, 'XML_PENDENTE');
  }
  const current = await daily.findDailyReview(input.classId, input.date);
  if (current) {
    const { file: priorFile, request } = await daily.reviewMetadata(current.id, current.runId);
    if (priorFile.id === file.id && isDeepStrictEqual(current.input, draft))
      return { id: current.id };
    if (request?.status === 'pendente')
      reject(
        'O pedido precisa ser devolvido ou cancelado antes de substituir o XML.',
        'EM_APROVACAO',
        409,
      );
  }
  const staged = await ingestion.stageDailyPortfolio({
    fileId: file.id,
    draft,
    layout: ANBIMA_LAYOUT,
    parserVersion: PARSER_VERSION,
    generator: parsed.generator,
    findings: parsed.funds.filter((fund) => !fund.block).flatMap((fund) => fund.findings),
    userId: input.userId,
  });
  return { id: staged.id };
}

type DailyReview = NonNullable<Awaited<ReturnType<typeof daily.findReview>>>;

type PreviousLine = NonNullable<
  Awaited<ReturnType<typeof daily.findPreviousPortfolio>>
>['lines'][number];

function rematch(line: PreviousLine, registry: RegistrySnapshot): string | null {
  const block = line.block as AnbimaLineBlock;
  if (!(block in ASSET_CLASS_OF)) return null;
  const match = matchLine(
    {
      source: 'xml_anbima',
      assetClass: ASSET_CLASS_OF[block],
      description: line.description,
      isin: line.isin,
      code: line.code,
      issuerCnpj: line.issuerCnpj,
    },
    registry.correspondence,
    registry.houseClassIsins,
  );
  return match.status === 'matched' ? match.instrumentId : null;
}

/** O PU do XML do dia por instrumento; a projeção só o usa para ativo de bolsa. */
function xmlDayPrices(draft: PositionDraft): Map<string, number> {
  const prices = new Map<string, number>();
  for (const line of draft.lines) {
    if (!line.instrumentId || line.exposure !== 'propria') continue;
    const price =
      line.unitPrice ?? (line.quantity ? Math.abs(line.marketValue / line.quantity) : null);
    if (price !== null && Number.isFinite(price)) prices.set(line.instrumentId, price);
  }
  return prices;
}

async function compare(review: DailyReview, now: Date) {
  const date = iso(review.positionDate);
  const draft = review.input as unknown as PositionDraft;
  const previous = await daily.findPreviousPortfolio(review.classId, date, now);
  if (!previous)
    return { draft, previous: null, projection: null, differences: [], unresolved: [] };

  const holdings = new Map<string, { quantity: number; cost: number }>();
  let cash = 0;
  const unresolved: string[] = [];
  // Linha da posição anterior sem instrumento (ISIN de preenchimento, como no DAMA) pode ter
  // sido cadastrada depois da publicação: reidentifica pelo cadastro de hoje, sem gravar nada.
  const registry = previous.lines.some(
    (line) => line.block !== 'caixa' && line.operation !== 'T' && !line.instrumentId,
  )
    ? await loadRegistrySnapshot({ validAt: now, knownAt: now })
    : null;
  for (const line of previous.lines) {
    const cost = Number(line.marketValue);
    if (line.block === 'caixa') {
      cash += cost;
    } else if (line.operation !== 'T') {
      const instrumentId = line.instrumentId ?? (registry ? rematch(line, registry) : null);
      if (!instrumentId || line.quantity === null) {
        unresolved.push(line.description);
        continue;
      }
      const quantity = Math.abs(Number(line.quantity)) * (line.operation === 'V' ? -1 : 1);
      const current = holdings.get(instrumentId) ?? { quantity: 0, cost: 0 };
      holdings.set(instrumentId, {
        quantity: current.quantity + quantity,
        cost: current.cost + cost,
      });
    }
  }
  const baseDate = iso(previous.positionDate);
  const basePrices = new Map(
    [...holdings].flatMap(([id, item]) =>
      item.quantity
        ? [
            [
              id,
              {
                source: previous.source,
                date: baseDate,
                price: Math.abs(item.cost / item.quantity),
              },
            ] as const,
          ]
        : [],
    ),
  );
  const projection = await projectDailyPortfolio({
    classId: review.classId,
    date,
    now,
    knownAtBase: previous.knownFrom,
    basePrices,
    xmlDayPrices: xmlDayPrices(draft),
    base: {
      date: baseDate,
      holdings,
      cash,
      receivables: Number(previous.receivables ?? 0),
      payables: Number(previous.payables ?? 0),
      quotas: Number(previous.quotaCount),
      entryCount: 0,
    },
  });
  projection.entryIds.sort();
  projection.lines.sort((a, b) => a.instrumentId.localeCompare(b.instrumentId));
  const header = draft.block.header;
  const names = new Map(
    previous.lines.flatMap((line) =>
      line.instrumentId ? [[line.instrumentId, line.description]] : [],
    ),
  );
  const differences = compareDailyPortfolios(
    {
      ...projection,
      lines: projection.lines.map((line) => ({ ...line, value: line.marketValue })),
    },
    {
      lines: draft.lines,
      receivables: header.valorreceber,
      payables: header.valorpagar,
      quotaCount: header.quantidade,
      quotaValue: header.valorcota,
      netAssets: header.patliq,
    },
    DAILY_COMPARISON_POLICY,
    names,
  );
  return { draft, previous, projection, differences, unresolved };
}

function lineView(line: LineDraft) {
  return {
    ordem: line.order,
    nome: line.description,
    instrumento: line.instrumentId,
    valor: line.marketValue,
    quantidade: line.quantity,
    preco: line.unitPrice,
  };
}

function checkView(draft: PositionDraft) {
  return {
    pl: draft.block.header.patliq,
    cota: draft.block.header.valorcota,
    cotas: draft.block.header.quantidade,
    a_receber: draft.block.header.valorreceber,
    a_pagar: draft.block.header.valorpagar,
    linhas: draft.lines.map(lineView),
    verificacoes: draft.checks,
  };
}

async function prepare(review: DailyReview, now: Date) {
  const [compared, metadata] = await Promise.all([
    compare(review, now),
    daily.reviewMetadata(review.id, review.runId),
  ]);
  const { draft, previous, projection, differences } = compared;
  const version = sha256Hex(
    Buffer.from(
      JSON.stringify({
        review: review.id,
        base: previous?.id,
        projection,
        differences,
        method: DAILY_CONSOLIDATION_VERSION,
        policy: DAILY_COMPARISON_POLICY,
      }),
    ),
  );
  const additions = new Map<string, LineDraft>();
  for (const line of projection?.lines ?? []) {
    const original = previous?.lines.find(
      (row) => row.instrumentId === line.instrumentId && row.block !== 'caixa',
    );
    if (
      !original ||
      line.marketValue === null ||
      draft.lines.some((row) => row.instrumentId === line.instrumentId)
    )
      continue;
    additions.set(line.instrumentId, {
      order: 0,
      block: original.block as LineDraft['block'],
      description: original.description,
      instrumentId: line.instrumentId,
      code: original.code,
      isin: original.isin,
      issuerCnpj: original.issuerCnpj,
      indexer: original.indexer,
      maturity: original.maturity ? iso(original.maturity) : null,
      quantity: Math.abs(line.quantity),
      unitPrice: line.price,
      marketValue: line.marketValue,
      operation: line.quantity < 0 ? 'V' : 'C',
      notional: Number(original.notional),
      provisionPct: original.provisionPct === null ? null : Number(original.provisionPct),
      riskLevel: original.riskLevel,
      exposure: original.exposure as LineDraft['exposure'],
      fields: {},
      repo: null,
    });
  }
  return { ...compared, ...metadata, version, additions };
}

export async function dailyReviewView(classId: string, date: string, now = new Date()) {
  assertDate(date, now);
  const review = await daily.findDailyReview(classId, date);
  if (!review) return null;
  const data = await prepare(review, now);
  const request = data.request;
  type Comparison = Awaited<ReturnType<typeof compare>>;
  const payload = request?.payload as {
    consolidado?: unknown;
    ajustes?: unknown;
    comparacao?: {
      base: string | null;
      paralela: Comparison['projection'];
      divergencias: Comparison['differences'];
      sem_identificacao: string[];
    };
  } | null;
  const frozen = request?.status === 'pendente' || review.publishedAt ? payload?.comparacao : null;
  return {
    id: review.id,
    arquivo: data.file.originalName,
    pedido: request ? { id: request.id, status: request.status, nota: request.decisionNote } : null,
    consolidado: payload?.consolidado ?? null,
    ajustes: payload?.ajustes ?? [],
    publicado_em: review.publishedAt?.toISOString() ?? null,
    versao: data.version,
    base: frozen ? frozen.base : data.previous ? iso(data.previous.positionDate) : null,
    xml: checkView(data.draft),
    paralela: frozen ? frozen.paralela : data.projection,
    divergencias: (frozen?.divergencias ?? data.differences).map((row, index) => ({
      ...row,
      key: `${row.key}:${index}`,
    })),
    sem_identificacao: frozen?.sem_identificacao ?? data.unresolved,
    inclusoes: [...data.additions.values()].map(lineView),
  };
}

export async function reviewConsolidation(
  id: string,
  submission: DailySubmission,
  now = new Date(),
) {
  const review = await daily.findReview(id);
  if (!review || review.voidedAt)
    reject('Carteira em revisão não encontrada.', 'REVISAO_NAO_ENCONTRADA', 404);
  const data = await prepare(review, now);
  if (submission.versao !== data.version)
    reject(
      'O XML, a carteira anterior ou o livro mudou. Atualize a comparação.',
      'COMPARACAO_DESATUALIZADA',
      409,
    );
  const draft = consolidateDailyPortfolio(data.draft, submission.ajustes, data.additions);
  return { review, data, draft };
}

export async function requestPublication(id: string, submission: DailySubmission, by: string) {
  const { review, data, draft } = await reviewConsolidation(id, submission);
  if (review.publishedAt) reject('Esta carteira já foi publicada.', 'JA_PUBLICADA', 409);
  if (!draft.reconciled || draft.block.header.quantidade <= 0)
    reject(
      'Resolva as verificações obrigatórias da carteira consolidada antes de solicitar aprovação.',
      'CONSOLIDADO_INVALIDO',
    );
  const date = iso(review.positionDate);
  const requestId = await openApprovalRequest({
    kind: approvalKind,
    subjectType: 'carteira_diaria',
    subjectId: id,
    fundId: review.fundId,
    subjectLabel: `${draft.block.header.nome ?? draft.fundCnpj} · ${date.split('-').reverse().join('/')}`,
    reason: submission.motivo,
    requestedBy: by,
    openKey: `publicacao:${review.classId}:${date}`,
    payload: {
      ...submission,
      classe: review.classId,
      data: date,
      consolidado: checkView(draft),
      comparacao: {
        base_id: data.previous?.id ?? null,
        base: data.previous ? iso(data.previous.positionDate) : null,
        paralela: data.projection,
        divergencias: data.differences,
        sem_identificacao: data.unresolved,
        politica: DAILY_COMPARISON_POLICY,
      },
    },
    before: {
      itens: [
        { rotulo: 'XML', valor: data.file.originalName },
        { rotulo: 'PL', valor: String(data.draft.block.header.patliq) },
      ],
    },
    after: {
      efeito: 'A aprovação publica esta versão no histórico oficial da classe.',
      itens: [
        { rotulo: 'PL consolidado', valor: String(draft.block.header.patliq) },
        ...submission.ajustes.map((item) => ({
          rotulo: `Ajuste · ${item.tipo}`,
          valor: item.motivo,
        })),
      ],
    },
  });
  return { pedido_id: requestId };
}

/**
 * Volta a carteira para a revisão: cancela o pedido de aprovação pendente (de quem pediu), para
 * corrigir ajustes ou trocar o XML. A carteira já publicada não volta: ela é anulada.
 */
export async function returnToReview(id: string, reason: string, by: string, now = new Date()) {
  const review = await daily.findReview(id);
  if (!review || review.voidedAt)
    reject('Carteira em revisão não encontrada.', 'REVISAO_NAO_ENCONTRADA', 404);
  if (review.publishedAt)
    reject('A carteira já foi publicada. Para corrigir, solicite a anulação.', 'JA_PUBLICADA', 409);
  const result = await daily.withdrawPendingRequest(id, by, reason, now);
  if (result.status === 'de_outra_pessoa')
    reject(
      'Só quem pediu a aprovação pode cancelá-la. Quem aprova pode devolver o pedido em Aprovações.',
      'SO_QUEM_PEDIU',
      403,
    );
  return { voltou: result.status === 'cancelado' };
}

/**
 * Anula a carteira do dia (e o upload que a originou), sem apagar nada. Antes da publicação vale
 * na hora; depois dela, vira um pedido que outra pessoa aprova.
 */
export async function voidReview(id: string, reason: string, by: string, now = new Date()) {
  const review = await daily.findReview(id);
  if (!review || review.voidedAt)
    reject('Carteira em revisão não encontrada.', 'REVISAO_NAO_ENCONTRADA', 404);
  const date = iso(review.positionDate);
  if (review.publishedAt) {
    const requestId = await openApprovalRequest({
      kind: voidApprovalKind,
      subjectType: 'carteira_diaria',
      subjectId: id,
      fundId: review.fundId,
      subjectLabel: `Anulação · ${date.split('-').reverse().join('/')}`,
      reason,
      requestedBy: by,
      openKey: `anulacao:${review.classId}:${date}`,
      payload: { classe: review.classId, data: date, motivo: reason },
      before: { itens: [{ rotulo: 'Carteira publicada', valor: date }] },
      after: {
        efeito:
          'A aprovação retira esta versão do histórico oficial da classe. O arquivo e a versão ficam guardados.',
        itens: [{ rotulo: 'Motivo', valor: reason }],
      },
    });
    return { anulada: false, pedido_id: requestId };
  }
  const { request } = await daily.reviewMetadata(id, review.runId);
  if (request?.status === 'pendente')
    reject(
      'O pedido de aprovação precisa ser cancelado antes de anular a carteira.',
      'EM_APROVACAO',
      409,
    );
  if (!(await daily.voidUnpublishedReview(id, by, reason, now)))
    reject('A carteira já foi publicada ou anulada. Atualize a tela.', 'REVISAO_MUDOU', 409);
  return { anulada: true, pedido_id: null };
}

export async function previewConsolidation(id: string, submission: DailySubmission) {
  const { draft } = await reviewConsolidation(id, submission);
  return checkView(draft);
}

export const dailyVoidExecutor: ApprovalExecutor = {
  kind: voidApprovalKind,
  label: 'Anulação de carteira',
  capability: 'reconciliar',
  whereToSee({ payload }) {
    const value = payload as { classe?: string; data?: string } | null;
    return value?.classe && value.data ? dayLink(value.classe, value.data) : null;
  },
  async execute({ subjectId, reason, approvedBy }) {
    const review = await daily.findReview(subjectId);
    if (!review) reject('Carteira em revisão não encontrada.', 'REVISAO_NAO_ENCONTRADA', 404);
    if (review.voidedAt) return { carteira_id: review.publishedPositionId };
    const positionId = await daily.voidPublishedReview(subjectId, approvedBy, reason, new Date());
    return { carteira_id: positionId };
  },
};

export const dailyPublicationExecutor: ApprovalExecutor = {
  kind: approvalKind,
  label: 'Publicação de carteira',
  capability: 'reconciliar',
  whereToSee({ payload }) {
    const value = payload as { classe?: string; data?: string } | null;
    return value?.classe && value.data ? dayLink(value.classe, value.data) : null;
  },
  async execute({ subjectId, payload, approvedBy }) {
    const existing = await daily.findReview(subjectId);
    if (existing?.publishedPositionId) return { carteira_id: existing.publishedPositionId };
    const now = new Date();
    const { review, data, draft } = await reviewConsolidation(
      subjectId,
      dailySubmissionSchema.parse(payload),
      now,
    );
    if (!draft.reconciled || draft.block.header.quantidade <= 0)
      reject('A carteira consolidada precisa passar pela validação.', 'CONSOLIDADO_INVALIDO');
    const positionId = await ingestion.publishDailyPortfolio(subjectId, draft, approvedBy, now);
    await domainEvents.emit('ingestao.execucao_concluida', {
      runId: review.runId,
      fileId: data.file.id,
    });
    return { carteira_id: positionId };
  },
};
