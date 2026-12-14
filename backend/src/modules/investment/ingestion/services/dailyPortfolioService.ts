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
  buildConsolidationStatement,
  type ConsolidationStatement,
} from '../utils/consolidationStatement';
import {
  consolidateDailyPortfolio,
  DAILY_CONSOLIDATION_VERSION,
} from '../utils/dailyConsolidation';
import {
  asManualDraft,
  newLineFor,
  sideFromDraft,
  sideFromPosition,
} from '../utils/manualPortfolio';
import {
  ASSET_CLASS_OF,
  buildPositionDraft,
  type LineDraft,
  type PositionDraft,
  type RegistrySnapshot,
} from '../utils/positionDraft';

/** O pedido de publicação é do fluxo antigo: hoje o analista publica; o executor resolve os que sobraram. */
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
        recentes: classReviews
          .map((row) => ({
            data: iso(row.positionDate),
            situacao: row.publishedAt ? ('publicada' as const) : ('em_revisao' as const),
          }))
          .sort((a, b) => b.data.localeCompare(a.data))
          .slice(0, 30),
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

/** As carteiras do XML que são da classe escolhida (uma por `<fundo>`); `null` se o arquivo foi recusado. */
async function classCandidates(file: Express.Multer.File, classId: string, now: Date) {
  const parsed = parseAnbimaFile(decodeAnbimaFile(file.buffer));
  if (parsed.status === 'recusado') return { parsed, drafts: null };
  const registry = await loadRegistrySnapshot({ validAt: now, knownAt: now });
  const drafts = parsed.funds.flatMap((fund) => {
    if (!fund.block) return [];
    const draft = buildPositionDraft({ ...fund, block: fund.block }, registry);
    return draft.classId === classId ? [draft] : [];
  });
  return { parsed, drafts };
}

const errorMessages = (draft: PositionDraft) =>
  draft.findings.filter((finding) => finding.severity === 'erro').map((finding) => finding.message);

/** O `input` da revisão sem o retrato da publicação: é o que o XML (ou a carteira manual) gerou. */
const stagedDraft = (input: unknown): PositionDraft => {
  const copy = { ...(input as Record<string, unknown>) };
  delete copy.publicacao;
  return copy as unknown as PositionDraft;
};

/**
 * Lê o XML sem guardar nada: devolve a(s) carteira(s) da classe escolhida, com a data que o próprio
 * arquivo traz, para o analista confirmar antes de avançar. A data não se escolhe: vem do XML.
 */
export async function readDailyXml(
  input: { classId: string; file: Express.Multer.File },
  now = new Date(),
) {
  const { parsed, drafts } = await classCandidates(input.file, input.classId, now);
  if (!drafts) {
    reject(
      parsed.findings.map((finding) => finding.message).join(' ') || 'O arquivo XML foi recusado.',
      'XML_RECUSADO',
    );
  }
  if (drafts.length === 0) {
    reject('O XML não tem carteira da classe escolhida.', 'XML_FORA_DO_CONTEXTO');
  }
  const today = dayInSaoPaulo(now);
  const carteiras = [];
  for (const draft of drafts) {
    const existing = await daily.findDailyReview(input.classId, draft.positionDate);
    const { header } = draft.block;
    carteiras.push({
      data: draft.positionDate,
      nome: header.nome,
      pl: header.patliq,
      cota: header.valorcota,
      cotas: header.quantidade,
      linhas: draft.lines.length,
      pronta: draft.status === 'publicada',
      data_futura: draft.positionDate > today,
      fecha: draft.reconciled,
      problemas: errorMessages(draft),
      situacao: existing ? (existing.publishedAt ? 'publicada' : 'em_revisao') : null,
    });
  }
  return { arquivo: input.file.originalname, carteiras };
}

export async function stageDailyXml(
  input: {
    classId: string;
    date: string;
    file: Express.Multer.File;
    userId: string;
    /** `xml`: a data é a do arquivo (confirmada). `manual`: o XML é de qualquer data e vale para `date`. */
    mode?: 'xml' | 'manual';
    /** Na carteira manual, a data do `<fundo>` de origem quando o arquivo traz mais de um. */
    sourceDate?: string | null;
  },
  now = new Date(),
) {
  const manual = input.mode === 'manual';
  assertDate(input.date, now);
  const file = await storeDailyFile(input);
  const { parsed, drafts } = await classCandidates(input.file, input.classId, now);
  if (!drafts) {
    await archiveRefusal(file.id, input.userId, parsed.findings, parsed.generator);
    reject(
      parsed.findings.map((finding) => finding.message).join(' ') || 'O arquivo XML foi recusado.',
      'XML_RECUSADO',
    );
  }
  const wanted = manual ? (input.sourceDate ?? null) : input.date;
  const matching = wanted ? drafts.filter((draft) => draft.positionDate === wanted) : drafts;
  const [source] = matching;
  if (matching.length !== 1 || source.status === 'pendente') {
    const message =
      matching.length > 1
        ? 'O XML traz mais de uma carteira da classe: informe a data do arquivo que vale.'
        : matching.length === 0
          ? manual
            ? 'O XML precisa conter uma carteira identificada para a classe escolhida.'
            : 'O XML precisa conter uma carteira identificada para a classe e a data selecionadas.'
          : 'Há dados de leitura ou cadastro pendentes. Corrija-os e envie o XML novamente.';
    const findings: IngestionFinding[] = [
      ...(source?.findings ?? []),
      { code: 'xml_fora_do_contexto', severity: 'erro', path: '/', message },
    ];
    await archiveRefusal(file.id, input.userId, findings, parsed.generator);
    reject(message, 'XML_PENDENTE');
  }
  const draft = manual ? asManualDraft(source, input.date, input.file.originalname) : source;
  const current = await daily.findDailyReview(input.classId, input.date);
  if (current) {
    const { file: priorFile, request } = await daily.reviewMetadata(current.id, current.runId);
    if (priorFile.id === file.id && isDeepStrictEqual(stagedDraft(current.input), draft))
      return { id: current.id, data: input.date };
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
  return { id: staged.id, data: input.date };
}

export type HistoricalStatus = 'publicada' | 'ignorada' | 'recusada';

/**
 * Lote histórico: cada arquivo é lido, e a carteira da própria data do XML é publicada **como o
 * XML a traz**, sem comparar com a carteira paralela e sem ajustes (são muitas carteiras antigas).
 * A carteira que não fecha, a de data futura e a de um dia que já tem carteira publicada pela
 * Nova Carteira ficam de fora, com o motivo; nada é apagado. O lote não dispara a reavaliação dos
 * controles (as datas são do passado; a carteira do dia, ao publicar, dispara).
 */
export async function publishHistoricalXml(
  input: { classId: string; file: Express.Multer.File; userId: string },
  now = new Date(),
) {
  const file = await storeDailyFile(input);
  const { parsed, drafts } = await classCandidates(input.file, input.classId, now);
  const arquivo = input.file.originalname;
  type Result = {
    data: string | null;
    situacao: HistoricalStatus;
    mensagem: string;
    pl: number | null;
    cota: number | null;
  };
  const refuse = (message: string): { arquivo: string; resultados: Result[] } => ({
    arquivo,
    resultados: [{ data: null, situacao: 'recusada', mensagem: message, pl: null, cota: null }],
  });
  if (!drafts) {
    await archiveRefusal(file.id, input.userId, parsed.findings, parsed.generator);
    return refuse(
      parsed.findings.map((finding) => finding.message).join(' ') || 'O arquivo XML foi recusado.',
    );
  }
  if (drafts.length === 0) {
    const message = 'O XML não tem carteira da classe escolhida.';
    await archiveRefusal(
      file.id,
      input.userId,
      [{ code: 'xml_fora_do_contexto', severity: 'erro', path: '/', message }],
      parsed.generator,
    );
    return refuse(message);
  }

  const today = dayInSaoPaulo(now);
  const results: Result[] = [];
  for (const draft of drafts) {
    const { header } = draft.block;
    const base = { data: draft.positionDate, pl: header.patliq, cota: header.valorcota };
    try {
      if (draft.positionDate > today) {
        results.push({ ...base, situacao: 'recusada', mensagem: 'A data do arquivo é futura.' });
        continue;
      }
      if (draft.status === 'pendente') {
        results.push({
          ...base,
          situacao: 'recusada',
          mensagem:
            errorMessages(draft).join(' ') ||
            'Há dados de leitura ou cadastro pendentes nesta carteira.',
        });
        continue;
      }
      if (!draft.reconciled || header.quantidade <= 0) {
        const failed = draft.checks
          .filter((check) => !check.ok && check.severity === 'erro')
          .map((check) => check.label);
        results.push({
          ...base,
          situacao: 'recusada',
          mensagem: `A carteira não fecha consigo mesma${failed.length ? `: ${failed.join('; ')}` : ''}.`,
        });
        continue;
      }
      const existing = await daily.findDailyReview(input.classId, draft.positionDate);
      if (existing?.publishedAt) {
        results.push({
          ...base,
          situacao: 'ignorada',
          mensagem:
            'Este dia já tem carteira publicada pela Nova Carteira. Para trocá-la, anule-a antes.',
        });
        continue;
      }
      const replaced = await daily.hasPublishedPosition(input.classId, draft.positionDate);
      const staged = await ingestion.stageDailyPortfolio({
        fileId: file.id,
        draft,
        layout: ANBIMA_LAYOUT,
        parserVersion: PARSER_VERSION,
        generator: parsed.generator,
        findings: parsed.funds.filter((fund) => !fund.block).flatMap((fund) => fund.findings),
        userId: input.userId,
      });
      await ingestion.publishDailyPortfolio(staged.id, draft, input.userId, now, {
        historico: true,
        ajustes: [],
        motivo: 'Lote histórico: vale o XML do administrador.',
        consolidado: checkView(draft),
      });
      results.push({
        ...base,
        situacao: 'publicada',
        mensagem: replaced
          ? 'Publicada; a versão que já estava no histórico ficou como anterior.'
          : 'Publicada.',
      });
    } catch (failure) {
      results.push({
        ...base,
        situacao: 'recusada',
        mensagem: failure instanceof Error ? failure.message : 'Não foi possível publicar.',
      });
    }
  }
  return { arquivo, resultados: results };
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

type Comparison = Awaited<ReturnType<typeof compare>>;

/** O demonstrativo da carteira `draft` contra a anterior publicada e a carteira paralela do livro. */
function statementOf(
  draft: PositionDraft,
  data: Pick<Comparison, 'previous' | 'projection' | 'unresolved'>,
): ConsolidationStatement {
  const projection = data.projection;
  // A paralela incompleta (ativo sem preço ou sem identificação) não vira coluna: seria número errado.
  const complete = projection && !projection.missingPrices.length && !data.unresolved.length;
  return buildConsolidationStatement({
    current: sideFromDraft(draft),
    previous: data.previous ? sideFromPosition(data.previous) : null,
    parallel: complete
      ? {
          netAssets: projection.netAssets,
          quotaValue: projection.quotaValue,
          quotas: projection.quotas,
          assets: projection.assets,
          cash: projection.cash,
          receivables: projection.receivables,
          payables: projection.payables,
        }
      : null,
    provisions: draft.provisions.map((provision) => ({
      code: provision.codprov,
      direction: provision.credeb,
      date: provision.dt,
      value: provision.valor,
    })),
    checks: draft.checks.map((check) => ({
      label: check.label,
      ok: check.ok,
      severity: check.severity,
      diff: check.diff,
    })),
  });
}

/** O demonstrativo no contrato externo (português, snake_case). */
function statementView(statement: ConsolidationStatement) {
  return {
    versao: statement.methodVersion,
    data: statement.date,
    data_anterior: statement.previousDate,
    leitura: statement.reading,
    balanco: statement.balance.map((row) => ({
      id: row.id,
      rotulo: row.label,
      tipo: row.kind,
      unidade: row.unit,
      anterior: row.previous,
      atual: row.current,
      paralela: row.parallel,
      variacao: row.change,
      peso: row.weight,
    })),
    ponte: statement.bridge && {
      pl_anterior: statement.bridge.previousNetAssets,
      resultado: statement.bridge.result,
      captacao_liquida: statement.bridge.netFlow,
      diferenca: statement.bridge.residual,
      pl_atual: statement.bridge.currentNetAssets,
      rentabilidade: statement.bridge.dailyReturn,
      variacao_da_cota: statement.bridge.quotaChange,
      variacao_das_cotas: statement.bridge.quotasChange,
    },
    contas: statement.accounts.map((item) => ({
      id: item.id,
      rotulo: item.label,
      anterior: item.previous,
      atual: item.current,
      variacao: item.change,
    })),
    composicao: statement.composition.map((item) => ({
      bloco: item.block,
      rotulo: item.label,
      valor: item.value,
      peso: item.weight,
      peso_anterior: item.previousWeight,
    })),
    posicoes: statement.positions.map((item) => ({
      chave: item.key,
      nome: item.name,
      bloco: item.block,
      identificado: item.instrumentId !== null,
      situacao: item.situation,
      quantidade_anterior: item.previousQuantity,
      preco_anterior: item.previousPrice,
      valor_anterior: item.previousValue,
      quantidade: item.quantity,
      preco: item.price,
      valor: item.value,
      efeito_quantidade: item.quantityEffect,
      efeito_preco: item.priceEffect,
      efeito_outros: item.otherEffect,
      variacao: item.change,
      peso: item.weight,
    })),
    provisoes: {
      credito: statement.provisions.credits,
      debito: statement.provisions.debits,
      quantidade: statement.provisions.count,
      itens: statement.provisions.items.map((item) => ({
        codigo: item.code,
        sentido: item.direction,
        data: item.date,
        valor: item.value,
      })),
    },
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

/** O que a carteira publicada (ou o pedido do fluxo antigo) guardou do que foi revisado. */
interface PublicationSnapshot {
  historico?: boolean;
  consolidado?: unknown;
  ajustes?: unknown;
  demonstrativo?: ReturnType<typeof statementView>;
  comparacao?: {
    base: string | null;
    paralela: Comparison['projection'];
    divergencias: Comparison['differences'];
    sem_identificacao: string[];
  };
}

export async function dailyReviewView(classId: string, date: string, now = new Date()) {
  assertDate(date, now);
  const review = await daily.findDailyReview(classId, date);
  if (!review) return null;
  const data = await prepare(review, now);
  const request = data.request;
  const own = (review.input as { publicacao?: PublicationSnapshot }).publicacao;
  const legacy = request?.payload as PublicationSnapshot | null;
  const frozenLegacy = request?.status === 'pendente' || review.publishedAt ? legacy : null;
  const snapshot = own ?? frozenLegacy;
  const frozen = snapshot?.comparacao ?? null;
  const draft = stagedDraft(review.input);
  return {
    id: review.id,
    data: iso(review.positionDate),
    arquivo: data.file.originalName,
    origem: draft.manual
      ? { tipo: 'manual' as const, data_xml: draft.manual.sourceDate }
      : { tipo: snapshot?.historico ? ('historico' as const) : ('xml' as const), data_xml: null },
    pedido: request ? { id: request.id, status: request.status, nota: request.decisionNote } : null,
    consolidado: snapshot?.consolidado ?? null,
    ajustes: snapshot?.ajustes ?? [],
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
    demonstrativo: snapshot?.demonstrativo ?? statementView(statementOf(data.draft, data)),
  };
}

/** As linhas dos ativos do cadastro que o analista incluiu à mão (ajuste `novo`). */
async function manualLines(adjustments: DailySubmission['ajustes']) {
  const wanted = adjustments.flatMap((item) => (item.tipo === 'novo' ? [item] : []));
  if (wanted.length === 0) return new Map<string, LineDraft>();
  const infos = await daily.instrumentsByIds(wanted.map((item) => item.instrumento));
  const lines = new Map<string, LineDraft>();
  for (const item of wanted) {
    const info = infos.find((candidate) => candidate.id === item.instrumento);
    if (!info) reject('Ativo do cadastro não encontrado para incluir.', 'ATIVO_INDISPONIVEL');
    const line = newLineFor(info, {
      quantity: item.quantidade,
      price: item.preco,
      value: item.valor,
    });
    if (!line) {
      reject(
        `"${info.name}" é de uma categoria que não entra à mão na carteira (sem bloco no XML).`,
        'CATEGORIA_SEM_BLOCO',
      );
    }
    lines.set(item.instrumento, line);
  }
  return lines;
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
  const extras = await manualLines(submission.ajustes);
  const draft = consolidateDailyPortfolio(data.draft, submission.ajustes, data.additions, extras);
  return { review, data, draft };
}

/**
 * Publica a carteira consolidada no histórico oficial da classe, na hora: quem revisa é quem
 * publica (decisão de 13/12/2026; o segundo olho ficou na anulação da carteira publicada). Antes de
 * gravar, confere de novo que a comparação não mudou e que o consolidado fecha. O retrato do que
 * foi revisado fica guardado junto da revisão.
 */
export async function publishReview(
  id: string,
  submission: DailySubmission,
  by: string,
  now = new Date(),
) {
  const { review, data, draft } = await reviewConsolidation(id, submission, now);
  if (review.publishedAt) reject('Esta carteira já foi publicada.', 'JA_PUBLICADA', 409);
  if (data.request?.status === 'pendente') {
    reject(
      'Há um pedido de aprovação desta carteira (fluxo antigo). Volte a carteira para a revisão para publicá-la.',
      'EM_APROVACAO',
      409,
    );
  }
  assertDate(iso(review.positionDate), now);
  if (!draft.reconciled || draft.block.header.quantidade <= 0)
    reject(
      'Resolva as verificações obrigatórias da carteira consolidada antes de publicar.',
      'CONSOLIDADO_INVALIDO',
    );
  const positionId = await ingestion.publishDailyPortfolio(id, draft, by, now, {
    ajustes: submission.ajustes,
    motivo: submission.motivo ?? null,
    consolidado: checkView(draft),
    comparacao: {
      base_id: data.previous?.id ?? null,
      base: data.previous ? iso(data.previous.positionDate) : null,
      paralela: data.projection,
      divergencias: data.differences,
      sem_identificacao: data.unresolved,
      politica: DAILY_COMPARISON_POLICY,
    },
    demonstrativo: statementView(statementOf(draft, data)),
  });
  await domainEvents.emit('ingestao.execucao_concluida', {
    runId: review.runId,
    fileId: data.file.id,
  });
  return { carteira_id: positionId };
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
  const { draft, data } = await reviewConsolidation(id, submission);
  return { consolidado: checkView(draft), demonstrativo: statementView(statementOf(draft, data)) };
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
