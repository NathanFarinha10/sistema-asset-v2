import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { getManagerScope } from '../../../../api/middlewares';
import type { PaymentBatchRow } from '../repositories/cashRepository';
import {
  contractFieldOf,
  mappingFromContract,
  mappingToContract,
  type PaymentsBatchParams,
  type PaymentsListQuery,
  type PaymentsSeriesQuery,
  type PaymentsTemplateQuery,
  type PaymentsUploadBody,
} from '../schemas/paymentsSchemas';
import {
  paymentsIngestionService,
  type PaymentsAnalysis,
} from '../services/paymentsIngestionService';
import {
  INSTALLMENT_FIELDS,
  MONTHLY_FIELDS,
  paymentsTemplateCsv,
  type PaymentLayout,
  type PaymentMapping,
} from '../utils/creditPayments';

/**
 * Gestão › Monitoramento › CCIs › pagamentos: prévia, envio, reprocessamento, histórico dos lotes e
 * as séries de recebimento e de rastro. O contrato externo é em português `snake_case`; a conversão é
 * feita aqui.
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const needFile = (req: Parameters<RequestHandler>[0]) => {
  if (!req.file) {
    throw new AppError('Envie o arquivo CSV no campo "arquivo".', 400, { code: 'ARQUIVO_AUSENTE' });
  }
  return req.file;
};

/** O mapeamento do corpo, no leiaute (o do corpo, ou nulo se ainda se vai reconhecer pelas colunas). */
function mappingOf(body: PaymentsUploadBody): PaymentMapping<string> | undefined {
  if (!body.mapeamento) return undefined;
  if (!body.formato) {
    throw new AppError('Informe o formato (campo "formato") junto com o mapeamento.', 422, {
      code: 'FORMATO_NAO_INFORMADO',
    });
  }
  const parsed = mappingFromContract(body.formato, body.mapeamento);
  if ('unknown' in parsed) {
    throw new AppError(`Campo de mapeamento desconhecido: ${parsed.unknown}`, 422, {
      code: 'MAPEAMENTO_INVALIDO',
    });
  }
  return parsed.mapping;
}

const fieldsOf = (layout: PaymentLayout) =>
  (layout === 'parcelas' ? INSTALLMENT_FIELDS : MONTHLY_FIELDS).map((f) => ({
    campo: contractFieldOf(layout, f.key),
    rotulo: f.label,
    obrigatorio: f.required,
  }));

const analysisOf = (a: PaymentsAnalysis) => ({
  arquivo: { nome: a.name, sha256: a.sha256, tamanho_bytes: a.size },
  colunas: a.headers,
  formato: a.layout,
  problema_no_formato: a.layoutProblem,
  campos: a.layout ? fieldsOf(a.layout) : [],
  mapeamento: a.layout ? mappingToContract(a.layout, a.mapping) : {},
  origem_do_mapeamento: a.mappingSource,
  problema_no_mapeamento: a.mappingProblem,
  leitura: a.read
    ? {
        recusa: a.read.refusal
          ? { codigo: a.read.refusal.code, mensagem: a.read.refusal.message }
          : null,
        data_base: a.read.asOf,
        totais: {
          linhas: a.read.counts.rows,
          linhas_lidas: a.read.counts.used,
          linhas_recusadas: a.read.counts.refusedRows,
          veiculos: a.read.counts.vehicles,
          meses: a.read.counts.months,
          com_fato_novo: a.plan?.changed.length ?? 0,
          sem_mudanca: a.plan?.unchanged ?? 0,
          veiculos_desconhecidos: a.plan?.unknownVehicles.length ?? 0,
        },
        veiculos_desconhecidos: a.plan?.unknownVehicles ?? [],
        achados: [...a.read.findings, ...(a.plan?.findings ?? [])].map((f) => ({
          codigo: f.code,
          linha: f.line,
          mensagem: f.message,
        })),
      }
    : null,
});

export const previewPaymentsFile: RequestHandler = async (req, res, next) => {
  try {
    const file = needFile(req);
    const body = req.body as PaymentsUploadBody;
    const analysis = await paymentsIngestionService.analyse(file.buffer, file.originalname, {
      layout: body.formato,
      mapping: mappingOf(body),
      asOf: body.data_base,
      scope: await getManagerScope(req),
    });
    res.json(analysisOf(analysis));
  } catch (error) {
    next(error);
  }
};

const outcomeOf = (outcome: Awaited<ReturnType<typeof paymentsIngestionService.receive>>) =>
  outcome.status === 'unchanged'
    ? { situacao: 'sem_mudanca', analise: analysisOf(outcome.analysis) }
    : {
        situacao: 'importado',
        lote_id: outcome.result.batchId,
        fatos: { abertos: outcome.result.facts.opened, fechados: outcome.result.facts.closed },
        analise: analysisOf(outcome.analysis),
      };

export const postPaymentsFile: RequestHandler = async (req, res, next) => {
  try {
    const file = needFile(req);
    const body = req.body as PaymentsUploadBody;
    const mapping = mappingOf(body);
    if (!mapping || !body.formato) {
      throw new AppError(
        'Confirme o formato e o mapeamento das colunas (campos "formato" e "mapeamento") antes de gravar. Peça a prévia para ver a sugestão.',
        422,
        { code: 'MAPEAMENTO_NAO_CONFIRMADO' },
      );
    }
    const outcome = await paymentsIngestionService.receive(
      file.buffer,
      file.originalname,
      { layout: body.formato, mapping, asOf: body.data_base, scope: await getManagerScope(req) },
      actor(req),
    );
    res.status(outcome.status === 'imported' ? 201 : 200).json(outcomeOf(outcome));
  } catch (error) {
    next(error);
  }
};

export const reprocessPaymentsBatch: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params as unknown as PaymentsBatchParams;
    const outcome = await paymentsIngestionService.reprocess(
      id,
      actor(req),
      new Date(),
      await getManagerScope(req),
    );
    res.status(outcome.status === 'imported' ? 201 : 200).json(outcomeOf(outcome));
  } catch (error) {
    next(error);
  }
};

const batchOf = (b: PaymentBatchRow) => ({
  id: b.id,
  data_referencia: b.referenceDate,
  recebido_em: b.importedAt,
  recebido_por: b.importedBy,
  arquivo: b.files[0]
    ? {
        nome: b.files[0].name,
        sha256: b.files[0].sha256,
        tamanho_bytes: b.files[0].size,
        formato: b.files[0].layout,
        mapeamento: mappingToContract(b.files[0].layout, b.files[0].mapping),
      }
    : null,
  totais: b.counts,
  achados: b.findings.map((f) => ({ codigo: f.code, mensagem: f.message })),
});

export const listPaymentBatches: RequestHandler = async (req, res, next) => {
  try {
    const { limite } = req.query as unknown as PaymentsListQuery;
    const batches = await paymentsIngestionService.list(limite, await getManagerScope(req));
    res.json({ lotes: batches.map(batchOf) });
  } catch (error) {
    next(error);
  }
};

export const getPaymentsTemplate: RequestHandler = (req, res) => {
  const { formato } = req.query as unknown as PaymentsTemplateQuery;
  res
    .type('text/csv; charset=utf-8')
    .setHeader('Content-Disposition', `attachment; filename="modelo-pagamentos-${formato}.csv"`)
    .send(paymentsTemplateCsv(formato));
};

export const getPaymentsSeries: RequestHandler = async (req, res, next) => {
  try {
    const { veiculo, meses } = req.query as unknown as PaymentsSeriesQuery;
    const s = await paymentsIngestionService.series(
      veiculo ?? null,
      meses,
      await getManagerScope(req),
    );
    res.json({
      versao: s.version,
      veiculo: s.vehicle,
      veiculos: s.vehicles,
      recebimentos: {
        pontos: s.receipts.points.map((p) => ({
          mes: p.month,
          valor: p.value,
          conhecido: p.known,
        })),
        media: s.receipts.average,
        media_sobre_meses: s.receipts.averageOver,
        total: s.receipts.total,
      },
      rastro: {
        pontos: s.vintage.points.map((p) => ({
          mes: p.month,
          pago: p.paid,
          em_aberto: p.overdue,
          pct_pago: p.pctPaid,
          pct_em_aberto: p.pctOverdue,
        })),
      },
      cobertura: s.coverage.map((c) => ({
        veiculo: c.vehicle,
        primeiro_mes: c.first,
        ultimo_mes: c.last,
        meses_com_dado: c.monthsWithData,
        meses_sem_dado: c.missingMonths,
      })),
    });
  } catch (error) {
    next(error);
  }
};
