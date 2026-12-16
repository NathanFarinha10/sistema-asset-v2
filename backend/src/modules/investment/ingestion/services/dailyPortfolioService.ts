import { isDeepStrictEqual } from 'node:util';

import { openApprovalRequest } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { domainEvents } from '@shared/events/domainEvents';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as daily from '../repositories/dailyPortfolioRepository';
import * as ingestion from '../repositories/ingestionRepository';
import { loadRegistrySnapshot } from '../repositories/registryReadRepository';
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
import { resolveMovementDecisions, type DecisionSummary } from '../utils/movementDecisions';
import {
  matchBoletas,
  MOVEMENT_SUGGESTION_VERSION,
  suggestMovements,
} from '../utils/movementSuggestions';
import { buildPositionDraft, type LineDraft, type PositionDraft } from '../utils/positionDraft';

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

/**
 * Escopo por gestora: a subclasse escolhida é de um fundo de uma gestora da pessoa? Subclasse que
 * não existe passa (quem responde "não encontrada" é a rota). Os jobs e executores internos não
 * passam por aqui: só a requisição HTTP traz um escopo.
 */
export async function assertClassInScope(scope: ManagerScope, classId: string) {
  const fundId = await daily.fundIdOfClass(classId);
  if (fundId) await assertFundsInScope(scope, [fundId]);
}

/** O mesmo para a carteira em revisão, pelo fundo gravado nela. Revisão inexistente passa. */
export async function assertReviewInScope(scope: ManagerScope, reviewId: string) {
  const review = await daily.findReview(reviewId);
  if (review) await assertFundsInScope(scope, [review.fundId]);
}

/** As subclasses do dia; com `scope`, só as dos fundos das gestoras da pessoa. */
export async function dailyQueue(now = new Date(), scope?: ManagerScope) {
  const today = dayInSaoPaulo(now);
  const [allClasses, reviews, history, allowed] = await Promise.all([
    daily.listDailyClasses(),
    daily.recentReviews(),
    daily.latestHistoryDates(),
    scope ? fundIdsInScope(scope) : Promise.resolve(null),
  ]);
  const classes = filterByFund(allClasses, allowed, (row) => row.fundClass.fundId);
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
          .sort((a, b) => b.data.localeCompare(a.data)),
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

/** As carteiras do XML que são da subclasse escolhida (uma por `<fundo>`); `null` se o arquivo foi recusado. */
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
 * Lê o XML sem guardar nada: devolve a(s) carteira(s) da subclasse escolhida, com a data que o próprio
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
    reject('O XML não tem carteira da subclasse escolhida.', 'XML_FORA_DO_CONTEXTO');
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
        ? 'O XML traz mais de uma carteira da subclasse: informe a data do arquivo que vale.'
        : matching.length === 0
          ? manual
            ? 'O XML precisa conter uma carteira identificada para a subclasse escolhida.'
            : 'O XML precisa conter uma carteira identificada para a subclasse e a data selecionadas.'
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
 * XML a traz**, sem ajustes e sem ler movimentações (são muitas carteiras antigas).
 * A carteira que não fecha consigo mesma também é publicada, marcada como "não fecha": o ajuste
 * vem depois, pela tela do dia (que a publica de novo, como versão nova). A de data futura, a sem
 * posições e a de um dia que já tem carteira publicada pela Nova Carteira ficam de fora, com o
 * motivo; nada é apagado. O lote não dispara a reavaliação dos controles (as datas são do
 * passado; a carteira do dia, ao publicar, dispara).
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
    /** A carteira fecha consigo mesma? Publicada sem fechar, pede ajuste depois. */
    fecha: boolean;
  };
  const refuse = (message: string): { arquivo: string; resultados: Result[] } => ({
    arquivo,
    resultados: [
      { data: null, situacao: 'recusada', mensagem: message, pl: null, cota: null, fecha: false },
    ],
  });
  if (!drafts) {
    await archiveRefusal(file.id, input.userId, parsed.findings, parsed.generator);
    return refuse(
      parsed.findings.map((finding) => finding.message).join(' ') || 'O arquivo XML foi recusado.',
    );
  }
  if (drafts.length === 0) {
    const message = 'O XML não tem carteira da subclasse escolhida.';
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
    const base = {
      data: draft.positionDate,
      pl: header.patliq,
      cota: header.valorcota,
      fecha: draft.reconciled,
    };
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
      if (header.quantidade <= 0) {
        results.push({
          ...base,
          situacao: 'recusada',
          mensagem: 'A carteira não tem cotas: não há o que publicar.',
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
        fecha: draft.reconciled,
        ajustes: [],
        motivo: 'Lote histórico: vale o XML do administrador.',
        consolidado: checkView(draft),
      });
      const failed = draft.checks
        .filter((check) => !check.ok && check.severity === 'erro')
        .map((check) => check.label);
      const note = replaced ? ' A versão que já estava no histórico ficou como anterior.' : '';
      results.push({
        ...base,
        situacao: 'publicada',
        mensagem: draft.reconciled
          ? `Publicada.${note}`
          : `Publicada, mas não fecha${failed.length ? ` (${failed.join('; ')})` : ''}. Ajuste a carteira pela tela do dia.${note}`,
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
type Previous = Awaited<ReturnType<typeof daily.findPreviousPortfolio>>;
type WindowBoleta = Awaited<ReturnType<typeof daily.boletasInWindow>>[number];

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

/** O demonstrativo da carteira `draft` contra a anterior publicada. */
function statementOf(draft: PositionDraft, previous: Previous): ConsolidationStatement {
  return buildConsolidationStatement({
    current: sideFromDraft(draft),
    previous: previous ? sideFromPosition(previous) : null,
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

/** Sem carteira publicada anterior não há o que comparar: toda posição seria "nova". */
const suggestionsOf = (statement: ConsolidationStatement) =>
  statement.previousDate ? suggestMovements(statement.positions) : [];

/**
 * A leitura de movimentações no contrato externo: as sugestões (o que a quantidade dos ativos
 * mostra) e as boletas do período, cruzadas. Com `decisions`, mostra também o que o analista
 * decidiu (é o retrato que fica guardado na publicação).
 */
function movementsView(
  statement: ConsolidationStatement,
  boletas: readonly WindowBoleta[],
  decisions: readonly DecisionSummary[] = [],
) {
  const suggestions = suggestionsOf(statement);
  const matches = matchBoletas(
    suggestions,
    boletas.map((boleta) => ({
      id: boleta.id,
      side: boleta.kind,
      instrumentId: boleta.instrumentId,
      quantity: boleta.quantity,
    })),
  );
  return {
    sugestoes: suggestions.map((item) => {
      const decision = decisions.find((row) => row.key === item.key);
      return {
        chave: item.key,
        nome: item.name,
        bloco: item.block,
        instrumento: item.instrumentId,
        situacao: item.situation,
        sentido: item.side,
        quantidade_anterior: item.previousQuantity,
        quantidade: item.quantity,
        quantidade_movimentada: item.moved,
        preco: item.price,
        valor_estimado: item.estimatedValue,
        boletas: matches
          .filter((match) => match.suggestionKeys.includes(item.key))
          .map((m) => m.id),
        decisao: decision
          ? {
              tipo: decision.decision,
              boleta_id: decision.boletaId,
              registrar_boleta: decision.registerBoleta,
              nota: decision.note,
              evento: decision.event,
              fator: decision.factor,
              valor: decision.amount,
            }
          : null,
      };
    }),
    boletas: boletas.map((boleta) => ({
      id: boleta.id,
      tipo: boleta.kind,
      data: boleta.tradeDate,
      instrumento: boleta.instrumentId,
      ativo: boleta.instrumentName,
      quantidade: boleta.quantity,
      preco: boleta.unitPrice,
      descricao: boleta.description,
      situacao: matches.find((match) => match.id === boleta.id)?.situation ?? 'sem_movimentacao',
    })),
  };
}

type MovementsView = ReturnType<typeof movementsView>;

/**
 * O que a análise do dia lê: a carteira do XML (ou manual), a anterior publicada, as boletas do
 * período e a versão que trava a submissão (se o XML, a base ou as boletas mudam, o analista
 * precisa reler antes de publicar).
 */
async function prepare(review: DailyReview, now: Date) {
  const date = iso(review.positionDate);
  const [previous, metadata] = await Promise.all([
    daily.findPreviousPortfolio(review.classId, date, now),
    daily.reviewMetadata(review.id, review.runId),
  ]);
  const boletas = await daily.boletasInWindow(
    review.classId,
    previous ? iso(previous.positionDate) : null,
    date,
  );
  const draft = stagedDraft(review.input);
  const version = sha256Hex(
    Buffer.from(
      JSON.stringify({
        review: review.id,
        draft,
        base: previous?.id ?? null,
        boletas: boletas.map((boleta) => [boleta.id, boleta.quantity, boleta.unitPrice]),
        method: DAILY_CONSOLIDATION_VERSION,
        movements: MOVEMENT_SUGGESTION_VERSION,
      }),
    ),
  );
  return { draft, previous, boletas, version, ...metadata };
}

/** O que a carteira publicada (ou o pedido do fluxo antigo) guardou do que foi revisado. */
interface PublicationSnapshot {
  historico?: boolean;
  /** Só no lote histórico: a carteira fechava consigo mesma quando foi publicada? */
  fecha?: boolean;
  consolidado?: unknown;
  ajustes?: unknown;
  demonstrativo?: ReturnType<typeof statementView>;
  movimentacoes?: MovementsView;
  base?: string | null;
  /** O pedido do fluxo antigo guardava a base dentro de `comparacao`. */
  comparacao?: { base: string | null };
}

/**
 * A carteira do lote histórico que foi publicada sem fechar espera um ajuste: a tela do dia deixa
 * revisá-la de novo e publicar a versão ajustada (a anterior fica como versão antiga).
 */
function isAdjustable(review: DailyReview, snapshot: PublicationSnapshot | undefined) {
  return (
    !!review.publishedAt && !review.voidedAt && !!snapshot?.historico && snapshot.fecha === false
  );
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
  const frozenBase = snapshot ? (snapshot.base ?? snapshot.comparacao?.base) : undefined;
  const statement = statementOf(data.draft, data.previous);
  return {
    id: review.id,
    data: iso(review.positionDate),
    arquivo: data.file.originalName,
    origem: data.draft.manual
      ? { tipo: 'manual' as const, data_xml: data.draft.manual.sourceDate }
      : { tipo: snapshot?.historico ? ('historico' as const) : ('xml' as const), data_xml: null },
    pedido: request ? { id: request.id, status: request.status, nota: request.decisionNote } : null,
    consolidado: snapshot?.consolidado ?? null,
    ajustes: snapshot?.ajustes ?? [],
    publicado_em: review.publishedAt?.toISOString() ?? null,
    ajustavel: isAdjustable(review, own),
    versao: data.version,
    base:
      frozenBase !== undefined
        ? frozenBase
        : data.previous
          ? iso(data.previous.positionDate)
          : null,
    xml: checkView(data.draft),
    movimentacoes: snapshot?.movimentacoes ?? movementsView(statement, data.boletas),
    demonstrativo: snapshot?.demonstrativo ?? statementView(statement),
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
      'O XML, a carteira anterior ou as boletas mudaram. Atualize a comparação.',
      'COMPARACAO_DESATUALIZADA',
      409,
    );
  const extras = await manualLines(submission.ajustes);
  const draft = consolidateDailyPortfolio(data.draft, submission.ajustes, extras);
  return { review, data, draft, statement: statementOf(draft, data.previous) };
}

/**
 * Publica a carteira consolidada no histórico oficial da subclasse, na hora: quem revisa é quem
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
  const { review, data, draft, statement } = await reviewConsolidation(id, submission, now);
  const reopened = isAdjustable(
    review,
    (review.input as { publicacao?: PublicationSnapshot }).publicacao,
  );
  if (review.publishedAt && !reopened) {
    reject('Esta carteira já foi publicada.', 'JA_PUBLICADA', 409);
  }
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
  const { movements, events, summary } = resolveMovementDecisions({
    // O lote histórico não lê movimentações: o ajuste posterior também não.
    suggestions: reopened ? [] : suggestionsOf(statement),
    decisions: submission.movimentacoes,
    boletas: data.boletas,
    previousPositionId: data.previous?.id ?? null,
    dateLabel: iso(review.positionDate).split('-').reverse().join('/'),
  });
  const positionId = await ingestion.publishDailyPortfolio(
    id,
    draft,
    by,
    now,
    {
      ...(reopened ? { historico: true, fecha: draft.reconciled } : {}),
      ajustes: submission.ajustes,
      motivo: submission.motivo ?? null,
      consolidado: checkView(draft),
      base_id: data.previous?.id ?? null,
      base: data.previous ? iso(data.previous.positionDate) : null,
      demonstrativo: statementView(statement),
      ...(reopened ? {} : { movimentacoes: movementsView(statement, data.boletas, summary) }),
    },
    movements,
    events,
    reopened,
  );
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
          'A aprovação retira esta versão do histórico oficial da subclasse. O arquivo e a versão ficam guardados.',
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
  const { draft, data, statement } = await reviewConsolidation(id, submission);
  return {
    consolidado: checkView(draft),
    demonstrativo: statementView(statement),
    movimentacoes: movementsView(statement, data.boletas),
  };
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
