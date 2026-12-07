import type { ApprovalExecutor } from '@shared/domain/approvals';

import { STAGE_APPROVAL_KIND } from '../repositories/pipelineRepository';
import { FUND_AREA_ROUTES, type FundArea } from '../utils/pipelineRules';

import { pipelineService } from './pipelineService';

/**
 * A aprovação de etapa da oportunidade de fundo (7/12/2026) como pedido de Atividades ›
 * Aprovações, direcionado a um usuário. Aprovar grava a aprovação da etapa e, estando completas
 * as da etapa, avança a oportunidade para a próxima.
 */
export const stageApprovalExecutor: ApprovalExecutor = {
  kind: STAGE_APPROVAL_KIND,
  label: 'Aprovação de etapa de oportunidade',
  capability: 'gerir_oportunidades',
  whereToSee: (request) => {
    const payload = request.payload as { area?: string };
    const route = FUND_AREA_ROUTES[payload.area as FundArea];
    return route ? `${route}?oportunidade=${request.subjectId}` : null;
  },
  async execute(request) {
    const payload = request.payload as { etapa: string; aprovacao: string; nota: string | null };
    return pipelineService.completeStageApproval({
      opportunityId: request.subjectId,
      stage: payload.etapa,
      approvalKey: payload.aprovacao,
      approverId: request.approvedBy,
      note: payload.nota,
    });
  },
};
