import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { creditDecisionService } from '../services/creditDecisionService';
import { creditReadService } from '../services/creditReadService';
import type {
  AnalysisBody,
  CollateralBody,
  CorrectionBody,
  MethodologyProposalBody,
  ReasonBody,
  StageBody,
  TransferBody,
} from '../schemas/decisionSchemas';
import type { CreditAnalysisKind } from '../utils/creditAnalysis';
import type { CreditCorrectableField } from '../utils/legacyCreditLoad';

/**
 * As escritas do analista sobre uma CCI e a proposta de metodologia (pacote gestao-de-ccis, etapa
 * 4). O contrato externo é em português `snake_case`; a conversão para o domínio (em inglês) é feita
 * aqui. Todas pedem `gerir_credito` (ver as rotas).
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

/** Escopo por gestora: a CCI da rota tem de ser de um fundo da gestora de quem escreve. */
const guardCredit = async (req: Parameters<RequestHandler>[0]) =>
  creditReadService.assertCreditInScope(req.params.id as string, await getManagerScope(req));

/** O valor do corpo (`{ nota, justificativa }` na nota qualitativa) na forma do domínio. */
function valueOf(body: AnalysisBody): unknown {
  const value = body.valor;
  if (value !== null && typeof value === 'object') {
    return {
      score: value.nota,
      ...(value.justificativa ? { justification: value.justificativa } : {}),
    };
  }
  return value;
}

export const postAnalysis: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as AnalysisBody;
    await guardCredit(req);
    const result = await creditDecisionService.decide(
      req.params.id as string,
      {
        kind: body.tipo as CreditAnalysisKind,
        key: body.criterio ?? '',
        value: valueOf(body),
        reason: body.motivo,
      },
      actor(req),
    );
    if (result.applied) {
      res.status(201).json({ aplicada: true, id: result.id });
      return;
    }
    // Aguarda o segundo olho: nada mudou ainda.
    res.status(202).json({ aplicada: false, pedido_id: result.requestId });
  } catch (error) {
    next(error);
  }
};

export const postStage: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as StageBody;
    await guardCredit(req);
    const { id } = await creditDecisionService.registerStage(
      req.params.id as string,
      { stage: body.etapa, date: body.data, note: body.nota },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postStageReversal: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as ReasonBody;
    await creditDecisionService.assertStageEventInScope(
      req.params.eventoId as string,
      await getManagerScope(req),
    );
    const { id } = await creditDecisionService.reverseStage(
      req.params.eventoId as string,
      body.motivo,
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postCorrection: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CorrectionBody;
    await guardCredit(req);
    const { id } = await creditDecisionService.correct(
      req.params.id as string,
      { field: body.campo as CreditCorrectableField, value: body.valor, reason: body.motivo },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postCorrectionRelease: RequestHandler = async (req, res, next) => {
  try {
    await guardCredit(req);
    const result = await creditDecisionService.release(
      req.params.id as string,
      req.params.campo as CreditCorrectableField,
      actor(req),
    );
    res.json({ liberadas: result.liberadas });
  } catch (error) {
    next(error);
  }
};

export const putCollateral: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CollateralBody;
    await guardCredit(req);
    const has = <K extends keyof CollateralBody>(key: K) => key in body;
    const patch = {
      ...(has('tem_retencao') ? { hasRetention: body.tem_retencao ?? null } : {}),
      ...(has('colateral_inicial') ? { initialRetained: body.colateral_inicial } : {}),
      ...(has('ltv_alvo') ? { targetLtv: body.ltv_alvo ?? null } : {}),
      ...(has('janela_meses') ? { reviewMonths: body.janela_meses ?? null } : {}),
      ...(has('proxima_reavaliacao') ? { nextReview: body.proxima_reavaliacao ?? null } : {}),
      ...(has('valor_venda_forcada') ? { forcedSaleValue: body.valor_venda_forcada ?? null } : {}),
      ...(has('data_laudo') ? { appraisalDate: body.data_laudo ?? null } : {}),
      ...(has('uf') ? { state: body.uf ?? null } : {}),
      ...(has('localizacao') ? { location: body.localizacao ?? null } : {}),
      ...(has('tipologia') ? { typology: body.tipologia ?? null } : {}),
      ...(has('area_m2') ? { areaM2: body.area_m2 ?? null } : {}),
      ...(has('pasta_url') ? { folderUrl: body.pasta_url ?? null } : {}),
    };
    const result = await creditDecisionService.saveCollateral(
      req.params.id as string,
      patch,
      body.motivo ?? null,
      actor(req),
    );
    res.json({ id: result.id, alterado: result.changed });
  } catch (error) {
    next(error);
  }
};

export const postTransfer: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as TransferBody;
    await guardCredit(req);
    const { id } = await creditDecisionService.addTransfer(
      req.params.id as string,
      { date: body.data, amount: body.valor, note: body.nota },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postTransferReversal: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as ReasonBody;
    await creditDecisionService.assertTransferInScope(
      req.params.repasseId as string,
      await getManagerScope(req),
    );
    const { id } = await creditDecisionService.reverseTransfer(
      req.params.repasseId as string,
      body.motivo,
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postMethodologyProposal: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as MethodologyProposalBody;
    const { requestId, changes } = await creditDecisionService.proposeMethodology(
      {
        label: body.versao,
        description: body.descricao ?? null,
        reason: body.motivo,
        patch: {
          ...(body.cobertura_minima !== undefined
            ? { minimumCoverage: body.cobertura_minima }
            : {}),
          ...(body.atraso_maximo_dias !== undefined
            ? { maxDaysPastDue: body.atraso_maximo_dias }
            : {}),
          ...(body.ltv_maximo !== undefined ? { maxLtv: body.ltv_maximo } : {}),
          ...(body.arrasto_por_veiculo !== undefined
            ? { contagionByVehicle: body.arrasto_por_veiculo }
            : {}),
          ...(body.percentuais_da_regua ? { pddPcts: body.percentuais_da_regua } : {}),
        },
      },
      actor(req),
    );
    res.status(202).json({ pedido_id: requestId, mudancas: changes });
  } catch (error) {
    next(error);
  }
};

export const getMethodologyHistory: RequestHandler = async (_req, res, next) => {
  try {
    const versions = await creditDecisionService.methodologyHistory();
    res.json({
      versoes: versions.map((v) => ({
        id: v.id,
        versao: v.label,
        descricao: v.description,
        fonte: v.source,
        origem_id: v.originId,
        vigente_desde: v.validFrom,
        encerrada_em: v.validTo,
        registrada_por: v.recordedBy,
      })),
    });
  } catch (error) {
    next(error);
  }
};
