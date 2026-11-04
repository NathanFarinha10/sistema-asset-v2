import { domainEvents } from '@shared/events/domainEvents';
import { logger } from '@shared/logger';

import { queueService } from './services/queueService';

/**
 * O que a fila escuta dos outros módulos. Cada execução da ingestão, lida, recusada ou com
 * falha, reabre a sincronização das pendências da ingestão (idempotente).
 */
export function registerQueueListeners(): void {
  domainEvents.on('ingestao.execucao_concluida', async ({ runId, fileId }) => {
    const result = await queueService.syncIngestion(new Date(), {
      evento: 'execucao_concluida',
      execucao_id: runId,
      arquivo_id: fileId,
    });
    logger.info('queue_ingestion_sync', { runId, ...result });
  });
}
