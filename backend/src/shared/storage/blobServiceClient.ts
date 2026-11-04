import { ClientSecretCredential } from '@azure/identity';
import { BlobServiceClient } from '@azure/storage-blob';

import { env } from '@shared/config/env';

let blobServiceClient: BlobServiceClient | null = null;

/**
 * Cria preguiçosamente um `BlobServiceClient` autenticado por uma identidade do
 * Azure AD (App Registration) via `ClientSecretCredential`. Essa credencial é
 * usada apenas para obter a *User Delegation Key* e assinar links de download
 * temporários e somente-leitura — o upload e a listagem continuam usando o SAS
 * de container. A identidade precisa apenas da role "Storage Blob Data Reader".
 */
export const getBlobServiceClient = (): BlobServiceClient => {
  if (!blobServiceClient) {
    const credential = new ClientSecretCredential(
      env.azureTenantId,
      env.azureClientId,
      env.azureClientSecret,
    );

    blobServiceClient = new BlobServiceClient(
      `https://${env.blobStorageAccountName}.blob.core.windows.net`,
      credential,
    );
  }

  return blobServiceClient;
};
