import { AppError } from '@shared/errors';

import * as repository from '../repositories/equityDataRepository';
import type { FlowRubric } from '../utils/flowAdjustments';

/**
 * O ajuste do analista sobre o fluxo mensal de um empreendimento (ADR 0013). Ajustar é acrescentar:
 * o que valia fecha o conhecimento e o novo abre, com motivo e autor; soltar o ajuste devolve a
 * célula ao valor da base. A planilha reimportada troca a base e não apaga o ajuste.
 */
export const equityAdjustmentService = {
  async adjust(
    input: {
      instrumentId: string;
      month: string;
      rubric: FlowRubric;
      value: number;
      reason: string;
    },
    recordedBy: string | null,
    now = new Date(),
  ): Promise<void> {
    const base = await repository.readBaseFlowValue(input.instrumentId, input.month, input.rubric);
    if (!base.hasFlow) {
      throw new AppError('Empreendimento sem fluxo no Real Estate Equity.', 404, {
        code: 'EMPREENDIMENTO_NAO_ENCONTRADO',
      });
    }
    await repository.setFlowAdjustment({
      ...input,
      baseValue: base.value,
      recordedBy,
      now,
    });
  },

  async release(
    input: { instrumentId: string; month: string; rubric: FlowRubric },
    now = new Date(),
  ): Promise<void> {
    const closed = await repository.releaseFlowAdjustment({ ...input, now });
    if (closed === 0) {
      throw new AppError('Não há ajuste do analista nesta célula.', 404, {
        code: 'AJUSTE_NAO_ENCONTRADO',
      });
    }
  },
};
