import { domainEvents } from '@shared/events/domainEvents';
import { logger } from '@shared/logger';

import { pipelineService } from './services/pipelineService';

/**
 * O que os funis escutam dos outros módulos. O fundo criado no Cadastro a partir de um fundo em
 * estruturação liga-se a ele (só se a estruturação ainda não tinha fundo).
 */
export function registerPipelineListeners(): void {
  domainEvents.on('cadastro.fundo_criado_da_estruturacao', async ({ fundId, structuringId }) => {
    const linked = await pipelineService.linkFund(structuringId, fundId);
    logger.info('pipeline_structuring_fund_linked', { structuringId, fundId, linked });
  });
}
