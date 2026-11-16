import { runInBackground } from '@shared/events/background';
import { domainEvents } from '@shared/events/domainEvents';

import { latestRunFindings } from './repositories/ingestionRepository';
import { reprocessFile } from './services/ingestionService';
import { filesToRelink } from './utils/relink';

/**
 * O que a ingestão escuta dos outros módulos. Quando o cadastro ganha identificadores, os
 * arquivos em que aquele papel ficou sem par são relidos do mesmo bruto (regra 6: reprocessar
 * é rodar de novo sobre o mesmo arquivo), em segundo plano. Cada releitura avisa a fila, que
 * fecha a pendência "Papel do arquivo sem cadastro" que sumiu.
 */
export function registerIngestionListeners(): void {
  domainEvents.on('cadastro.identificadores_incluidos', async ({ instrumentId, identifiers }) => {
    runInBackground(`releitura das carteiras do instrumento ${instrumentId}`, async () => {
      const fileIds = filesToRelink(await latestRunFindings(), identifiers);
      for (const fileId of fileIds) await reprocessFile(fileId, null);
      return { arquivos_relidos: fileIds.length };
    });
  });
}
