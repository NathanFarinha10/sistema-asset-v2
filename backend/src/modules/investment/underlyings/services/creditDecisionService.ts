import { logger } from '@shared/logger';
import { AppError } from '@shared/errors';
import { openApprovalRequest } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import type { ManagerScope } from '@shared/domain/managerScope';

import * as assessments from '../repositories/creditAssessmentRepository';
import * as decisions from '../repositories/creditDecisionRepository';
import * as repository from '../repositories/creditRepository';
import { creditConfigurationSchema } from '../schemas/methodologySchemas';
import {
  ANALYSIS_KIND_LABELS,
  analysisKey,
  describeAnalysis,
  needsApproval,
  qualitativeCriteria,
  validateAnalysis,
  type AnalysisValue,
  type CreditAnalysisKind,
} from '../utils/creditAnalysis';
import {
  addMonths,
  safeFolderUrl,
  statement,
  TYPOLOGIES,
  type Transfer,
} from '../utils/creditCollateral';
import type { CreditConfiguration } from '../utils/creditMethodology';
import {
  applyMethodologyPatch,
  describeMethodologyChanges,
  type MethodologyPatch,
} from '../utils/creditMethodologyChange';
import { CREDIT_EXECUTION_STAGE_KEYS, stageLabel } from '../utils/execution';
import { CREDIT_CORRECTABLE_FIELDS, type CreditCorrectableField } from '../utils/legacyCreditLoad';
import { creditAssessmentService } from './creditAssessmentService';
import { creditReadService } from './creditReadService';

/**
 * O que o analista decide sobre uma CCI e a metodologia (pacote gestao-de-ccis, etapa 4). Cada
 * escrita só acrescenta (ADR 0004), leva autor, data e motivo, e depois reexecuta o motor para a tela
 * ler um resultado que já conta com a decisão (a execução é idempotente por hash: sem mudança de
 * entrada devolve a que existe). As decisões que mudam o que se publica (rating do comitê,
 * elegibilidade, default declarado, recuperação) e a metodologia nova passam pelo segundo olho:
 * quem pede nunca aprova.
 */

export const ANALYSIS_REQUEST = 'credito_decisao_analise';
export const METHODOLOGY_REQUEST = 'credito_metodologia';

const today = () => new Date().toISOString().slice(0, 10);
const br = (iso: string) => iso.split('-').reverse().join('/');
const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const unauthenticated = () => new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });

async function requireCredit(id: string) {
  const row = await repository.creditById(id, new Date());
  if (!row) {
    throw new AppError('Lastro de crédito não encontrado.', 404, { code: 'LASTRO_NAO_ENCONTRADO' });
  }
  return row;
}

/**
 * Reexecuta o motor depois de uma escrita que muda as entradas. Falha aqui não desfaz a decisão
 * (ela já está gravada com o motivo); o analista roda de novo pela tela.
 */
async function refreshAssessment(by: string | null): Promise<void> {
  try {
    await creditAssessmentService.run(by);
  } catch (error) {
    logger.warn('credito_motor_nao_reexecutou', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------------------------------------------------------ */
/* Decisões de análise                                                                               */
/* ------------------------------------------------------------------------------------------------ */

export interface AnalysisInput {
  kind: CreditAnalysisKind;
  key: string;
  value: unknown;
  reason: string;
}

async function validated(input: AnalysisInput, config: CreditConfiguration) {
  if (input.kind === 'qualitative' && !input.key) {
    throw new AppError('Diga o critério da nota qualitativa.', 422, {
      code: 'CRITERIO_OBRIGATORIO',
    });
  }
  const key = input.kind === 'qualitative' ? input.key : '';
  const result = validateAnalysis(input.kind, key, input.value, config);
  if (!result.ok) throw new AppError(result.message, 422, { code: 'DECISAO_INVALIDA' });
  return { key, value: result.value };
}

const criterionName = (config: CreditConfiguration, key: string) =>
  qualitativeCriteria(config).find((c) => c.criterion.id === key)?.criterion.name;

function currentOf(
  row: Awaited<ReturnType<typeof requireCredit>>,
  kind: string,
  key: string,
): AnalysisValue | undefined {
  const open = row.analysis.find((a) => a.kind === kind && a.key === key);
  if (!open || open.cleared) return undefined;
  return open.value as AnalysisValue;
}

const showValue = (kind: CreditAnalysisKind, value: AnalysisValue | undefined): string => {
  if (value === undefined || value === null) return 'sem decisão';
  if (kind === 'qualitative') return String((value as { score: number }).score);
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  return String(value);
};

export const creditDecisionService = {
  /** Confere que o marco da execução é de uma CCI do escopo (o marco inexistente segue ao 404). */
  async assertStageEventInScope(eventId: string, scope: ManagerScope): Promise<void> {
    if (scope.all) return;
    const event = await decisions.findExecutionEvent(eventId);
    if (event) await creditReadService.assertCreditInScope(event.instrumentId, scope);
  },

  /** Confere que o repasse é de uma CCI do escopo (o repasse inexistente segue ao 404). */
  async assertTransferInScope(transferId: string, scope: ManagerScope): Promise<void> {
    if (scope.all) return;
    const transfer = await decisions.findTransfer(transferId);
    if (transfer) await creditReadService.assertCreditInScope(transfer.instrumentId, scope);
  },

  /**
   * Registra uma decisão de análise. DSCR e nota qualitativa entram na hora; as que mudam o que se
   * publica abrem um pedido para outra pessoa aprovar (`applied: false`). `value: null` limpa.
   */
  async decide(instrumentId: string, input: AnalysisInput, by: string | null, now = new Date()) {
    if (!by) throw unauthenticated();
    const row = await requireCredit(instrumentId);
    const methodology = await creditAssessmentService.methodology(now);
    const { key, value } = await validated(input, methodology.configuration);
    const current = currentOf(row, input.kind, key);
    if (sameValue(current ?? null, value)) {
      throw new AppError('A decisão já é essa: nada a registrar.', 409, { code: 'SEM_MUDANCA' });
    }

    if (needsApproval(input.kind)) {
      const label = describeAnalysis(
        input.kind,
        key,
        value,
        criterionName(methodology.configuration, key),
      );
      const requestId = await openApprovalRequest({
        kind: ANALYSIS_REQUEST,
        subjectType: 'lastro_credito',
        subjectId: instrumentId,
        subjectLabel: `${row.name}: ${label}`,
        fundId: null,
        payload: { instrument_id: instrumentId, kind: input.kind, key, value },
        before: {
          itens: [
            { rotulo: 'CCI', valor: row.name },
            { rotulo: ANALYSIS_KIND_LABELS[input.kind], valor: showValue(input.kind, current) },
            { rotulo: 'Proposto', valor: showValue(input.kind, value) },
          ],
        },
        after: {
          efeito:
            'A decisão passa a valer no rating e na provisão da CCI a partir da aprovação, e o motor reexecuta. A decisão anterior fica no histórico, com autor e motivo.',
        },
        reason: input.reason,
        requestedBy: by,
        openKey: analysisKey(`credito:${instrumentId}:${input.kind}`, key),
      });
      return { applied: false as const, requestId };
    }

    const id = await decisions.recordAnalysis({
      instrumentId,
      kind: input.kind,
      key,
      value,
      reason: input.reason,
      validFrom: today(),
      recordedBy: by,
      approvedBy: null,
      approvalRequestId: null,
      now,
    });
    await refreshAssessment(by);
    return { applied: true as const, id };
  },

  /** O que o pedido aprovado faz: reconfere a metodologia de hoje e grava com quem aprovou. */
  async executeDecision(
    request: { payload: unknown; reason: string; requestedBy: string; approvedBy: string },
    now = new Date(),
  ) {
    const payload = request.payload as {
      instrument_id: string;
      kind: CreditAnalysisKind;
      key: string;
      value: unknown;
    };
    await requireCredit(payload.instrument_id);
    const methodology = await creditAssessmentService.methodology(now);
    const { key, value } = await validated(
      { kind: payload.kind, key: payload.key, value: payload.value, reason: request.reason },
      methodology.configuration,
    );
    const id = await decisions.recordAnalysis({
      instrumentId: payload.instrument_id,
      kind: payload.kind,
      key,
      value,
      reason: request.reason,
      validFrom: today(),
      recordedBy: request.requestedBy,
      approvedBy: request.approvedBy,
      approvalRequestId: null,
      now,
    });
    await refreshAssessment(request.approvedBy);
    return { decisao_id: id };
  },

  /* ---------------------------------------- execução 9.514 ---------------------------------------- */

  /** Registra a entrada da CCI numa etapa da execução. Só se acrescenta; o erro se estorna. */
  async registerStage(
    instrumentId: string,
    input: { stage: string; date: string; note: string | null },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const row = await requireCredit(instrumentId);
    if (!CREDIT_EXECUTION_STAGE_KEYS.includes(input.stage)) {
      throw new AppError('Essa não é uma etapa da execução.', 422, { code: 'ETAPA_INVALIDA' });
    }
    if (input.date > today()) {
      throw new AppError('A data da etapa não pode ser futura.', 422, { code: 'DATA_FUTURA' });
    }
    const reversed = new Set(row.executions.map((e) => e.reversesId).filter(Boolean));
    const active = row.executions.filter((e) => !e.reversesId && !reversed.has(e.id));
    const last = active[active.length - 1];
    if (last && last.stage === input.stage) {
      throw new AppError(`A CCI já está em "${stageLabel(input.stage)}".`, 409, {
        code: 'ETAPA_JA_REGISTRADA',
      });
    }
    const datedLast = [...active].reverse().find((e) => e.date);
    if (datedLast?.date && input.date < datedLast.date) {
      throw new AppError(
        `A etapa não pode ser anterior a "${stageLabel(datedLast.stage)}" (${br(datedLast.date)}).`,
        422,
        { code: 'ETAPA_ANTERIOR' },
      );
    }
    const id = await decisions.addExecutionEvent({
      instrumentId,
      stage: input.stage,
      date: input.date,
      note: input.note,
      reversesId: null,
      recordedBy: by,
      now,
    });
    return { id };
  },

  /** Estorna um marco: ele deixa de valer e o anterior volta a ser a etapa atual. */
  async reverseStage(eventId: string, reason: string, by: string | null, now = new Date()) {
    if (!by) throw unauthenticated();
    const event = await decisions.findExecutionEvent(eventId);
    if (!event) {
      throw new AppError('Marco da execução não encontrado.', 404, {
        code: 'MARCO_NAO_ENCONTRADO',
      });
    }
    if (event.reversesId || event.reversed) {
      throw new AppError('Esse marco já foi estornado (ou é um estorno).', 409, {
        code: 'MARCO_JA_ESTORNADO',
      });
    }
    const id = await decisions.addExecutionEvent({
      instrumentId: event.instrumentId,
      stage: event.stage,
      date: event.date,
      note: `Estorno: ${reason}`,
      reversesId: event.id,
      recordedBy: by,
      now,
    });
    return { id, instrumentId: event.instrumentId };
  },

  /* ----------------------------------------- correções ----------------------------------------- */

  /** Fixa o valor de um campo da servicer (com motivo). A correção vale sobre o fato. */
  async correct(
    instrumentId: string,
    input: { field: CreditCorrectableField; value: string | number; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const row = await requireCredit(instrumentId);
    if (!CREDIT_CORRECTABLE_FIELDS.includes(input.field)) {
      throw new AppError('Esse campo não aceita correção.', 422, { code: 'CAMPO_INVALIDO' });
    }
    const textual = ['indexer', 'maturity', 'debtorName', 'vehicle'];
    const wantsText = textual.includes(input.field);
    if (wantsText !== (typeof input.value === 'string')) {
      throw new AppError(wantsText ? 'Esse campo é texto.' : 'Esse campo é número.', 422, {
        code: 'VALOR_INVALIDO',
      });
    }
    if (input.field === 'maturity' && !/^\d{4}-\d{2}-\d{2}$/.test(String(input.value))) {
      throw new AppError('A data é AAAA-MM-DD.', 422, { code: 'VALOR_INVALIDO' });
    }
    if (input.field === 'vehicle') {
      const vehicles = await repository.vehiclesAt(now);
      const found = [...vehicles.values()].some(
        (v) => v.name.toLowerCase() === String(input.value).toLowerCase(),
      );
      if (!found) {
        throw new AppError('Esse veículo não existe no cadastro de veículos.', 422, {
          code: 'VEICULO_DESCONHECIDO',
        });
      }
    }
    const open = await decisions.openCorrection(instrumentId, input.field);
    if (open && open.value === input.value) {
      throw new AppError('O campo já está fixado nesse valor.', 409, { code: 'SEM_MUDANCA' });
    }
    const id = await decisions.setCorrection({
      instrumentId,
      field: input.field,
      value: input.value,
      reason: input.reason,
      validFrom: row.fact.dataBase,
      recordedBy: by,
      now,
    });
    await refreshAssessment(by);
    return { id };
  },

  /** Solta a correção: o valor da servicer volta a valer (a linha fica no histórico). */
  async release(
    instrumentId: string,
    field: CreditCorrectableField,
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    await requireCredit(instrumentId);
    const count = await decisions.releaseCorrection(instrumentId, field, now);
    if (count === 0) {
      throw new AppError('O campo não tem correção aberta.', 409, { code: 'SEM_CORRECAO' });
    }
    await refreshAssessment(by);
    return { liberadas: count };
  },

  /* ----------------------------------------- colateral ----------------------------------------- */

  /** Grava os parâmetros do colateral e os dados do imóvel (merge parcial; `null` limpa). */
  async saveCollateral(
    instrumentId: string,
    patch: decisions.CollateralPatch,
    reason: string | null,
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    await requireCredit(instrumentId);
    const next = { ...patch };
    if (patch.folderUrl) {
      const safe = safeFolderUrl(patch.folderUrl);
      if (!safe) {
        throw new AppError('O link da pasta precisa ser http ou https.', 422, {
          code: 'LINK_INVALIDO',
        });
      }
      next.folderUrl = safe;
    }
    if (patch.typology) {
      const current = (await decisions.openCollateral(instrumentId))?.typology ?? null;
      if (
        !(TYPOLOGIES as readonly string[]).includes(patch.typology) &&
        patch.typology !== current
      ) {
        throw new AppError(`A tipologia é uma de: ${TYPOLOGIES.join(', ')}.`, 422, {
          code: 'TIPOLOGIA_INVALIDA',
        });
      }
    }
    if (patch.state) next.state = patch.state.trim().toUpperCase();
    const result = await decisions.saveCollateral({
      instrumentId,
      patch: next,
      reason,
      source: 'manual',
      validFrom: today(),
      recordedBy: by,
      now,
    });
    if (result.changed) await refreshAssessment(by);
    return result;
  },

  /** Registra um repasse (devolução) de colateral retido e agenda a próxima reavaliação. */
  async addTransfer(
    instrumentId: string,
    input: { date: string; amount: number; note: string | null },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw unauthenticated();
    const row = await requireCredit(instrumentId);
    if (input.date > today()) {
      throw new AppError('A data do repasse não pode ser futura.', 422, { code: 'DATA_FUTURA' });
    }
    const terms = await decisions.openCollateral(instrumentId);
    const transfers: Transfer[] = row.transfers.map((t) => ({ ...t }));
    const { retained } = statement(terms?.initialRetained ?? 0, transfers);
    if (input.amount > retained + 0.005) {
      throw new AppError(
        `O repasse (${brl(input.amount)}) é maior que o colateral retido (${brl(retained)}).`,
        422,
        { code: 'REPASSE_MAIOR_QUE_RETIDO' },
      );
    }
    const id = await decisions.addTransfer({
      instrumentId,
      date: input.date,
      amount: input.amount,
      note: input.note,
      reversesId: null,
      recordedBy: by,
      now,
    });
    const months = terms?.reviewMonths && terms.reviewMonths > 0 ? terms.reviewMonths : 3;
    const next = addMonths(input.date, months);
    if (next && (!terms?.nextReview || next > terms.nextReview)) {
      await decisions.saveCollateral({
        instrumentId,
        patch: { nextReview: next },
        reason: 'Próxima reavaliação: a data do último repasse mais a janela.',
        source: 'manual',
        validFrom: today(),
        recordedBy: by,
        now,
      });
    }
    await refreshAssessment(by);
    return { id };
  },

  async reverseTransfer(transferId: string, reason: string, by: string | null, now = new Date()) {
    if (!by) throw unauthenticated();
    const transfer = await decisions.findTransfer(transferId);
    if (!transfer) {
      throw new AppError('Repasse não encontrado.', 404, { code: 'REPASSE_NAO_ENCONTRADO' });
    }
    if (transfer.reversesId || transfer.reversed) {
      throw new AppError('Esse repasse já foi estornado (ou é um estorno).', 409, {
        code: 'REPASSE_JA_ESTORNADO',
      });
    }
    const id = await decisions.addTransfer({
      instrumentId: transfer.instrumentId,
      date: transfer.date,
      amount: transfer.amount,
      note: `Estorno: ${reason}`,
      reversesId: transfer.id,
      recordedBy: by,
      now,
    });
    await refreshAssessment(by);
    return { id, instrumentId: transfer.instrumentId };
  },

  /* ----------------------------------------- metodologia ----------------------------------------- */

  /**
   * Propõe uma versão nova da metodologia: aplica os parâmetros ao que vale hoje, valida pelas
   * invariantes do motor e abre o pedido para outra pessoa aprovar. Nada muda até a aprovação.
   */
  async proposeMethodology(
    input: { label: string; description: string | null; reason: string; patch: MethodologyPatch },
    by: string | null,
  ) {
    if (!by) throw unauthenticated();
    const current = await creditAssessmentService.methodology(new Date());
    if (current.label.trim().toLowerCase() === input.label.trim().toLowerCase()) {
      throw new AppError(`Já existe a versão "${input.label}": use outro rótulo.`, 409, {
        code: 'VERSAO_JA_EXISTE',
      });
    }
    const applied = applyMethodologyPatch(current.configuration, input.patch);
    if (!applied.ok) throw new AppError(applied.message, 422, { code: 'METODOLOGIA_INVALIDA' });
    const parsed = creditConfigurationSchema.safeParse({
      ...applied.configuration,
      methodology: { ...applied.configuration.methodology, version: input.label.trim() },
    });
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? 'A metodologia proposta não passa nas invariantes.',
        422,
        { code: 'METODOLOGIA_INVALIDA' },
      );
    }
    const changes = describeMethodologyChanges(
      current.configuration,
      parsed.data as CreditConfiguration,
    );
    if (changes.length === 0) {
      throw new AppError('A proposta não muda nenhum parâmetro.', 409, { code: 'SEM_MUDANCA' });
    }
    const requestId = await openApprovalRequest({
      kind: METHODOLOGY_REQUEST,
      subjectType: 'metodologia_credito',
      subjectId: current.id,
      subjectLabel: `Metodologia de crédito: versão ${input.label.trim()}`,
      fundId: null,
      payload: {
        origin_id: current.id,
        label: input.label.trim(),
        description: input.description,
        configuration: parsed.data,
      },
      before: {
        itens: [
          { rotulo: 'Versão vigente', valor: current.label },
          { rotulo: 'Versão proposta', valor: input.label.trim() },
          ...changes.map((change) => ({ rotulo: 'Muda', valor: change })),
        ],
      },
      after: {
        efeito:
          'A versão nova passa a valer na próxima execução do motor; a versão atual é encerrada e fica no histórico, e as execuções já gravadas continuam com a versão com que foram feitas.',
      },
      reason: input.reason,
      requestedBy: by,
      openKey: 'credito_metodologia',
    });
    return { requestId, changes };
  },

  async executeMethodology(
    request: { payload: unknown; reason: string; requestedBy: string; approvedBy: string },
    now = new Date(),
  ) {
    const payload = request.payload as {
      origin_id: string;
      label: string;
      description: string | null;
      configuration: unknown;
    };
    const current = await creditAssessmentService.methodology(now);
    if (current.id !== payload.origin_id) {
      throw new AppError(
        'A metodologia vigente mudou depois do pedido: faça uma nova proposta sobre a versão atual.',
        409,
        { code: 'METODOLOGIA_MUDOU' },
      );
    }
    const parsed = creditConfigurationSchema.parse(payload.configuration);
    const id = await assessments.createMethodologyVersion({
      label: payload.label,
      description: payload.description,
      payload: parsed,
      originId: payload.origin_id,
      source: 'manual',
      recordedBy: request.approvedBy,
      now,
    });
    await refreshAssessment(request.approvedBy);
    return { versao_id: id, versao: payload.label };
  },

  /** As versões da metodologia, da mais nova para a mais antiga. */
  methodologyHistory: () => assessments.methodologyHistory(),
};

/** O executor das decisões de análise, registrado no `app.ts`. */
export const analysisDecisionExecutor: ApprovalExecutor = {
  kind: ANALYSIS_REQUEST,
  label: 'Decisão de análise de crédito',
  capability: 'gerir_credito',
  whereToSee: (request) => `/operacao/ccis/${request.subjectId}/analise`,
  execute: (request) => creditDecisionService.executeDecision(request),
};

/** O executor da metodologia nova, registrado no `app.ts`. */
export const methodologyExecutor: ApprovalExecutor = {
  kind: METHODOLOGY_REQUEST,
  label: 'Metodologia de crédito',
  capability: 'gerir_credito',
  whereToSee: () => '/operacao/ccis?aba=metodologia',
  execute: (request) => creditDecisionService.executeMethodology(request),
};
