import {
  BlobSASPermissions,
  SASProtocol,
  generateBlobSASQueryParameters,
  type UserDelegationKey,
} from '@azure/storage-blob';

import { env } from '@shared/config/env';

import { getBlobServiceClient } from './blobServiceClient';

const READ_ONLY_URL_TTL_MS = 15 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export type DelegationWindow = {
  userDelegationKey: UserDelegationKey;
  startsOn: Date;
  expiresOn: Date;
};

/**
 * Obtém uma User Delegation Key válida por uma janela curta. A mesma chave pode
 * assinar vários blobs (ex.: na listagem), evitando uma chamada de rede por
 * arquivo.
 */
export const openDelegationWindow = async (): Promise<DelegationWindow> => {
  const now = Date.now();
  const startsOn = new Date(now - CLOCK_SKEW_MS);
  const expiresOn = new Date(now + READ_ONLY_URL_TTL_MS);
  const userDelegationKey = await getBlobServiceClient().getUserDelegationKey(startsOn, expiresOn);

  return { userDelegationKey, startsOn, expiresOn };
};

/**
 * Gera uma URL de download temporária e somente-leitura (`sp=r`, `sr=b`) para um
 * blob, assinada com a User Delegation Key da janela informada.
 */
export const signReadOnlyUrl = (blobName: string, window: DelegationWindow): string => {
  const sas = generateBlobSASQueryParameters(
    {
      containerName: env.blobStorageContainerName,
      blobName,
      permissions: BlobSASPermissions.parse('r'),
      startsOn: window.startsOn,
      expiresOn: window.expiresOn,
      protocol: SASProtocol.Https,
    },
    window.userDelegationKey,
    env.blobStorageAccountName,
  ).toString();

  const blobClient = getBlobServiceClient()
    .getContainerClient(env.blobStorageContainerName)
    .getBlobClient(blobName);

  return `${blobClient.url}?${sas}`;
};
