import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

import { getManagerScope } from '../../../../api/middlewares';
import type { ServicerBatchRow } from '../repositories/servicerRepository';
import {
  FIELD_CONTRACT,
  mappingToContract,
  type ServicerBatchParams,
  type ServicerListQuery,
  type ServicerUploadBody,
} from '../schemas/servicerSchemas';
import {
  servicerIngestionService,
  type ServicerAnalysis,
} from '../services/servicerIngestionService';
import type { ServicerPlan } from '../utils/servicerIngestion';
import { SERVICER_FIELDS, templateCsv } from '../utils/servicerSheet';

/**
 * Gestão › Lastros › arquivo da servicer: prévia, envio, reprocessamento e histórico dos lotes. O
 * contrato externo é em português `snake_case`; a conversão é feita aqui.
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const findingsOf = (plan: ServicerPlan) =>
  plan.findings.map((f) => ({
    codigo: f.code,
    codigo_cci: f.contractCode,
    linha: f.line,
    mensagem: f.message,
  }));

/** O que a ingestão faria, para quem envia confirmar com o número na frente. */
const planOf = (plan: ServicerPlan) => ({
  recusa: plan.refusal ? { codigo: plan.refusal.code, mensagem: plan.refusal.message } : null,
  data_base: plan.dataBase,
  totais: {
    linhas: plan.counts.rows,
    sem_codigo: plan.counts.withoutCode,
    casadas: plan.counts.matched,
    com_fato_novo: plan.counts.changed,
    sem_mudanca: plan.counts.unchanged,
    sem_cadastro: plan.counts.unmatched,
    ausentes_no_arquivo: plan.counts.absent,
    linhas_recusadas: plan.counts.refusedRows,
    codigos_repetidos: plan.counts.duplicates,
    campos_herdados: plan.counts.carriedFields,
    veiculos_novos: plan.counts.newVehicles,
  },
  veiculos_novos: plan.newVehicles,
  pendencias: plan.pendencies.map((p) => ({
    tipo: p.kind,
    titulo: p.title,
    assunto: p.subjectLabel,
  })),
  achados: findingsOf(plan),
});

const analysisOf = (a: ServicerAnalysis) => ({
  arquivo: { nome: a.name, sha256: a.sha256, tamanho_bytes: a.size },
  colunas: a.headers,
  campos: SERVICER_FIELDS.map((f) => ({
    campo: FIELD_CONTRACT[f.key],
    rotulo: f.label,
    obrigatorio: f.required,
  })),
  mapeamento: mappingToContract(a.mapping),
  origem_do_mapeamento: a.mappingSource,
  problema_no_mapeamento: a.mappingProblem,
  plano: a.plan ? planOf(a.plan) : null,
});

const batchOf = (b: ServicerBatchRow) => ({
  id: b.id,
  data_referencia: b.referenceDate,
  recebido_em: b.importedAt,
  recebido_por: b.importedBy,
  arquivo: b.files[0]
    ? {
        nome: b.files[0].name,
        sha256: b.files[0].sha256,
        tamanho_bytes: b.files[0].size,
        mapeamento: mappingToContract(b.files[0].mapping),
      }
    : null,
  totais: b.counts,
  achados: b.findings.map((f) => ({
    codigo: f.code,
    codigo_cci: f.contractCode,
    linha: f.line,
    mensagem: f.message,
  })),
});

const needFile = (req: Parameters<RequestHandler>[0]) => {
  if (!req.file) {
    throw new AppError('Envie o arquivo CSV no campo "arquivo".', 400, { code: 'ARQUIVO_AUSENTE' });
  }
  return req.file;
};

export const previewServicerFile: RequestHandler = async (req, res, next) => {
  try {
    const file = needFile(req);
    const body = req.body as ServicerUploadBody;
    const analysis = await servicerIngestionService.analyse(file.buffer, file.originalname, {
      mapping: body.mapeamento,
      dataBase: body.data_base,
      defaultVehicle: body.veiculo_padrao,
      scope: await getManagerScope(req),
    });
    res.json(analysisOf(analysis));
  } catch (error) {
    next(error);
  }
};

const outcomeOf = (outcome: Awaited<ReturnType<typeof servicerIngestionService.receive>>) =>
  outcome.status === 'unchanged'
    ? { situacao: 'sem_mudanca', plano: planOf(outcome.plan) }
    : {
        situacao: 'importado',
        lote_id: outcome.result.batchId,
        fatos: { abertos: outcome.result.facts.opened, fechados: outcome.result.facts.closed },
        veiculos_abertos: outcome.result.vehiclesOpened,
        pendencias_abertas: outcome.result.pendenciesOpened,
        pendencias_resolvidas: outcome.result.pendenciesResolved,
        plano: planOf(outcome.plan),
      };

export const postServicerFile: RequestHandler = async (req, res, next) => {
  try {
    const file = needFile(req);
    const body = req.body as ServicerUploadBody;
    if (!body.mapeamento) {
      throw new AppError(
        'Confirme o mapeamento das colunas (campo "mapeamento") antes de gravar. Peça a prévia para ver a sugestão.',
        422,
        { code: 'MAPEAMENTO_NAO_CONFIRMADO' },
      );
    }
    const outcome = await servicerIngestionService.receive(
      file.buffer,
      file.originalname,
      {
        mapping: body.mapeamento,
        dataBase: body.data_base,
        defaultVehicle: body.veiculo_padrao,
        scope: await getManagerScope(req),
      },
      actor(req),
    );
    res.status(outcome.status === 'imported' ? 201 : 200).json(outcomeOf(outcome));
  } catch (error) {
    next(error);
  }
};

export const reprocessServicerBatch: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params as unknown as ServicerBatchParams;
    const outcome = await servicerIngestionService.reprocess(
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

export const listServicerBatches: RequestHandler = async (req, res, next) => {
  try {
    const { limite } = req.query as unknown as ServicerListQuery;
    const batches = await servicerIngestionService.list(limite, await getManagerScope(req));
    res.json({ lotes: batches.map(batchOf) });
  } catch (error) {
    next(error);
  }
};

export const getServicerTemplate: RequestHandler = (_req, res) => {
  res
    .type('text/csv; charset=utf-8')
    .setHeader('Content-Disposition', 'attachment; filename="modelo-servicer.csv"')
    .send(templateCsv());
};
