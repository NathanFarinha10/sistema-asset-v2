import { ContainerClient } from '@azure/storage-blob';

import { env } from '@shared/config/env';

let containerClient: ContainerClient | null = null;

/**
 * Cria preguiçosamente um único `ContainerClient` a partir da SAS URL do
 * container (`BLOB_STORAGE_SAS_URL`). A URL já inclui o token SAS, então os
 * `BlockBlobClient` derivados herdam a assinatura e suas `.url` ficam
 * diretamente baixáveis. O cliente só é construído no primeiro uso para que
 * apenas importar o módulo (puxado pelo router de arquivos) não abra conexão
 * durante o bootstrap.
 */
export const getContainerClient = (): ContainerClient => {
  if (!containerClient) {
    containerClient = new ContainerClient(env.blobStorageSasUrl);
  }

  return containerClient;
};
