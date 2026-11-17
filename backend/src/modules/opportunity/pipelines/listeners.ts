import { domainEvents } from '@shared/events/domainEvents';
import { logger } from '@shared/logger';

import { pipelineService } from './services/pipelineService';
import { prospectService } from './services/prospectService';

/**
 * O que os funis escutam dos outros módulos. O fundo criado no Cadastro a partir de um fundo em
 * estruturação liga-se a ele (só se a estruturação ainda não tinha fundo).
 */
export function registerPipelineListeners(): void {
  domainEvents.on('cadastro.fundo_criado_da_estruturacao', async ({ fundId, structuringId }) => {
    const linked = await pipelineService.linkFund(structuringId, fundId);
    logger.info('pipeline_structuring_fund_linked', { structuringId, fundId, linked });
  });
  // Novos Ativos: o instrumento criado no Cadastro e a operação aberta na esteira ligam-se ao
  // ativo em análise de onde vieram.
  domainEvents.on('cadastro.instrumento_criado_do_ativo', async ({ instrumentId, prospectId }) => {
    const linked = await prospectService.linkInstrument(prospectId, instrumentId);
    logger.info('prospect_instrument_linked', { prospectId, instrumentId, linked });
  });
  domainEvents.on('esteira.operacao_aberta_do_ativo', async ({ operationId, prospectId }) => {
    const linked = await prospectService.linkOperation(prospectId, operationId);
    logger.info('prospect_operation_linked', { prospectId, operationId, linked });
  });
}
