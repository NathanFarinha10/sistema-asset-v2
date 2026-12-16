import type { Prisma } from '@prisma/client';
import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  FileDetailRow,
  FileListRow,
  PositionDetailRow,
} from '../repositories/ingestionReadRepository';
import type { ListFilesQuery } from '../schemas/ingestionSchemas';
import { ingestionReadService } from '../services/ingestionReadService';
import {
  previewAnbimaFile,
  receiveAnbimaFile,
  reprocessFile,
  type IngestionPreview,
  type IngestionSummary,
  type PositionSummary,
} from '../services/ingestionService';
import type { IngestionFinding } from '../types/finding.types';
import type { FileSummary } from '../utils/fileSummary';

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const num = (value: Prisma.Decimal | null): number | null =>
  value === null ? null : Number(value);

const RUN_STATUS: Record<string, string> = {
  RUNNING: 'em_execucao',
  DONE: 'concluida',
  REFUSED: 'recusada',
  FAILED: 'falhou',
};

/** Achado gravado (JSON) → contrato em português. */
const toFindings = (value: unknown) =>
  (Array.isArray(value) ? (value as IngestionFinding[]) : []).map((f) => ({
    codigo: f.code,
    severidade: f.severity,
    caminho: f.path,
    mensagem: f.message,
    valor: f.value ?? null,
    detalhes: f.details ?? null,
  }));

const toChecks = (value: unknown) =>
  (Array.isArray(value) ? (value as Record<string, unknown>[]) : []).map((c) => ({
    id: c.id,
    rotulo: c.label,
    esperado: c.expected,
    obtido: c.actual,
    diferenca: c.diff,
    fecha: c.ok,
    severidade: c.severity,
  }));

const toRun = (run: FileListRow['runs'][number] | FileDetailRow['runs'][number]) => ({
  id: run.id,
  situacao: RUN_STATUS[run.status] ?? run.status,
  motivo: run.trigger,
  leiaute: run.layout,
  versao_do_leitor: run.parserVersion,
  gerador: run.generator,
  iniciada_em: run.startedAt.toISOString(),
  terminada_em: run.finishedAt?.toISOString() ?? null,
  achados: toFindings(run.findings),
});

const toFileItem = (file: FileListRow | FileDetailRow, summary: FileSummary) => {
  const [run] = file.runs;
  return {
    id: file.id,
    nome: file.originalName,
    fonte: file.source,
    sha256: file.sha256,
    tamanho_bytes: file.sizeBytes,
    recebido_em: file.receivedAt.toISOString(),
    recebido_por: file.receivedBy,
    ultima_execucao: run
      ? { id: run.id, situacao: RUN_STATUS[run.status] ?? run.status, motivo: run.trigger }
      : null,
    carteiras: summary.positions,
    pendentes: summary.pending,
    nao_conciliadas: summary.unreconciled,
    achados: summary.findings,
    tem_erro_de_leitura: summary.hasReadErrors,
    tem_aviso_de_valores: summary.hasCheckWarnings,
    fundos: summary.funds.map((f) => ({ cnpj: f.cnpj, nome_no_arquivo: f.name })),
    primeira_data: summary.firstDate,
    ultima_data: summary.lastDate,
  };
};

const toPositionHeader = (
  p: FileDetailRow['runs'][number]['positions'][number] | PositionDetailRow,
) => ({
  id: p.id,
  indice: p.fundIndex,
  fundo_cnpj: p.fundCnpj,
  fundo_id: p.fundId,
  classe_id: p.classId,
  nome_no_arquivo: p.fileFundName,
  isin_header: p.headerIsin,
  data: day(p.positionDate),
  situacao: p.status,
  classe_casada_por: p.classMatch,
  vigente: p.knownTo === null,
  conhecido_desde: p.knownFrom.toISOString(),
  conhecido_ate: p.knownTo?.toISOString() ?? null,
  administrador: p.administratorName,
  tipo_anbima: p.fundTypeCode,
  cota: num(p.quotaValue),
  quantidade_de_cotas: num(p.quotaCount),
  pl: num(p.netAssets),
  ativos: num(p.totalAssets),
  a_receber: num(p.receivables),
  a_pagar: num(p.payables),
  cotas_a_emitir: num(p.quotasToIssue),
  cotas_a_resgatar: num(p.quotasToRedeem),
  concilia: p.reconciled,
  conferencias: toChecks(p.checks),
  achados: toFindings(p.findings),
  fonte: p.source,
  reconstrucao: p.reconstruction,
  sistema_anterior: p.legacyMeta,
});

const toSummaryPosition = (p: PositionSummary) => ({
  indice: p.fundIndex,
  fundo_cnpj: p.fundCnpj,
  nome_no_arquivo: p.fundName,
  isin_header: p.headerIsin,
  data: p.positionDate,
  situacao: p.status,
  classe_casada_por: p.classMatch,
  concilia: p.reconciled,
  conferencias: toChecks(p.checks),
  linhas: p.lines,
  achados: toFindings(p.findings),
});

const toSummary = (s: IngestionSummary) => ({
  arquivo_id: s.fileId,
  sha256: s.sha256,
  ja_recebido: s.duplicate,
  execucao_id: s.runId,
  situacao_da_execucao: s.runStatus ? (RUN_STATUS[s.runStatus] ?? s.runStatus) : null,
  achados_do_arquivo: toFindings(s.fileFindings),
  carteiras: s.positions.map(toSummaryPosition),
  versoes_substituidas: s.superseded,
});

const toPreview = (p: IngestionPreview) => ({
  sha256: p.sha256,
  tamanho_bytes: p.sizeBytes,
  ja_recebido: p.alreadyReceived
    ? { arquivo_id: p.alreadyReceived.fileId, nome: p.alreadyReceived.originalName }
    : null,
  situacao: p.status,
  gerador: p.generator,
  achados_do_arquivo: toFindings(p.fileFindings),
  carteiras: p.positions.map(toSummaryPosition),
});

export const listFiles: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListFilesQuery;
    const result = await ingestionReadService.list(query, await getManagerScope(req));
    res.json({
      arquivos: result.items.map(({ row, summary }) => toFileItem(row, summary)),
      contagens: result.counts,
      total_recebidos: result.total,
      limite: result.limit,
    });
  } catch (error) {
    next(error);
  }
};

export const getFile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const { file, summary, positionsShown } = await ingestionReadService.fileDetail(
      req.params.id,
      await getManagerScope(req),
    );
    const [lastRun] = file.runs;
    res.json({
      arquivo: {
        ...toFileItem(file, summary),
        conteudo: file.contentType,
        execucoes: file.runs.map(toRun),
        carteiras_mostradas_limite: positionsShown,
        carteiras_total: summary.positions,
        carteiras: (lastRun?.positions ?? []).map((p) => ({
          ...toPositionHeader(p),
          linhas: p._count.lines,
          provisoes: p._count.provisions,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPosition: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const p = await ingestionReadService.positionDetail(req.params.id, await getManagerScope(req));
    res.json({
      carteira: {
        ...toPositionHeader(p),
        arquivo: { id: p.run.file.id, nome: p.run.file.originalName },
        execucao_id: p.runId,
        linhas: p.lines.map((l) => ({
          ordem: l.lineOrder,
          bloco: l.block,
          codigo: l.code,
          isin: l.isin,
          descricao: l.description,
          emissor_cnpj: l.issuerCnpj,
          indexador: l.indexer,
          vencimento: day(l.maturity),
          quantidade: num(l.quantity),
          pu: num(l.unitPrice),
          valor: num(l.marketValue),
          face: num(l.notional),
          operacao: l.operation,
          pdd: num(l.provisionPct),
          exposicao: l.exposure,
          instrumento_id: l.instrumentId,
        })),
        provisoes: p.provisions.map((pr) => ({
          ordem: pr.provisionOrder,
          codigo: pr.code,
          sentido: pr.direction,
          data: day(pr.date),
          valor: num(pr.value),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const previewFile: RequestHandler = async (req, res, next) => {
  try {
    const file = req.file as Express.Multer.File;
    const preview = await previewAnbimaFile(file.buffer);
    // O arquivo igual que já foi recebido só aparece (nome e id) para quem alcança algum fundo dele.
    if (
      preview.alreadyReceived &&
      !(await ingestionReadService.fileVisible(
        preview.alreadyReceived.fileId,
        await getManagerScope(req),
      ))
    ) {
      preview.alreadyReceived = null;
    }
    res.json({ previa: { nome: file.originalname, ...toPreview(preview) } });
  } catch (error) {
    next(error);
  }
};

export const receiveFile: RequestHandler = async (req, res, next) => {
  try {
    const file = req.file as Express.Multer.File;
    const summary = await receiveAnbimaFile({
      bytes: file.buffer,
      originalName: file.originalname,
      contentType: file.mimetype || 'application/xml',
      userId: req.auth?.userId ?? null,
    });
    res.status(summary.duplicate ? 200 : 201).json({ envio: toSummary(summary) });
  } catch (error) {
    next(error);
  }
};

export const reprocess: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await ingestionReadService.assertFileInScope(req.params.id, await getManagerScope(req));
    const summary = await reprocessFile(req.params.id, req.auth?.userId ?? null);
    res.status(201).json({ envio: toSummary(summary) });
  } catch (error) {
    next(error);
  }
};
