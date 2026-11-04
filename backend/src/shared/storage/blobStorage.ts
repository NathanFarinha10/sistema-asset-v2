import { AppError } from '@shared/errors';

import { env } from '@shared/config/env';

import { getBlobServiceClient } from './blobServiceClient';
import { getContainerClient } from './containerClient';
import { openDelegationWindow, signReadOnlyUrl } from './userDelegationSas';

export type UploadBlobParams = {
  blobName: string;
  buffer: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
};

export type UploadBlobResult = {
  url: string;
  urlExpiresOn: string;
  requestId?: string;
};

export type StoredBlob = {
  name: string;
  url: string;
  urlExpiresOn: string;
  contentType?: string;
  sizeBytes: number;
  createdOn?: Date;
  lastModified?: Date;
  metadata?: Record<string, string>;
};

export type DownloadBlobResult = {
  stream: NodeJS.ReadableStream;
  contentType?: string;
  contentLength?: number;
};

export type BlobStorage = {
  uploadBlob(params: UploadBlobParams): Promise<UploadBlobResult>;
  listBlobs(): Promise<StoredBlob[]>;
  downloadBlob(blobName: string): Promise<DownloadBlobResult>;
  deleteBlob(blobName: string): Promise<void>;
};

const isBlobNotFound = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  ((error as { statusCode?: number }).statusCode === 404 ||
    (error as { code?: string }).code === 'BlobNotFound');

/**
 * Wrapper de leitura/escrita sobre o container do Azure Blob Storage. O plano de
 * dados (upload e listagem) usa o SAS de container; os links de download são
 * URLs temporárias e somente-leitura (User Delegation SAS) assinadas com a
 * credencial Azure AD. Qualquer falha de comunicação é traduzida para `AppError`
 * 502, sem vazar detalhes técnicos do provedor para a resposta HTTP.
 */
export const blobStorage: BlobStorage = {
  async uploadBlob({
    blobName,
    buffer,
    contentType,
    metadata,
  }: UploadBlobParams): Promise<UploadBlobResult> {
    try {
      const blockBlobClient = getContainerClient().getBlockBlobClient(blobName);

      const response = await blockBlobClient.uploadData(buffer, {
        blobHTTPHeaders: { blobContentType: contentType },
        metadata,
      });

      const window = await openDelegationWindow();

      return {
        url: signReadOnlyUrl(blobName, window),
        urlExpiresOn: window.expiresOn.toISOString(),
        requestId: response.requestId,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError('Não foi possível enviar o arquivo para o armazenamento', 502, {
        code: 'FALHA_BLOB_STORAGE',
      });
    }
  },

  async listBlobs(): Promise<StoredBlob[]> {
    try {
      const containerClient = getContainerClient();
      const blobs: Omit<StoredBlob, 'url' | 'urlExpiresOn'>[] = [];

      for await (const blob of containerClient.listBlobsFlat({ includeMetadata: true })) {
        blobs.push({
          name: blob.name,
          contentType: blob.properties.contentType,
          sizeBytes: blob.properties.contentLength ?? 0,
          createdOn: blob.properties.createdOn,
          lastModified: blob.properties.lastModified,
          metadata: blob.metadata,
        });
      }

      if (blobs.length === 0) {
        return [];
      }

      const window = await openDelegationWindow();
      const urlExpiresOn = window.expiresOn.toISOString();

      return blobs.map((blob) => ({
        ...blob,
        url: signReadOnlyUrl(blob.name, window),
        urlExpiresOn,
      }));
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError('Não foi possível listar os arquivos do armazenamento', 502, {
        code: 'FALHA_BLOB_STORAGE',
      });
    }
  },

  /**
   * Abre um stream de leitura do blob para o backend repassar ao cliente (pipe),
   * sem nunca expor a URL do Azure. Usa a credencial Azure AD (token renovado
   * automaticamente pelo SDK), então o download não depende de nenhum link com
   * prazo de expiração.
   */
  async downloadBlob(blobName: string): Promise<DownloadBlobResult> {
    try {
      const blobClient = getBlobServiceClient()
        .getContainerClient(env.blobStorageContainerName)
        .getBlobClient(blobName);

      const response = await blobClient.download();

      if (!response.readableStreamBody) {
        throw new AppError('Arquivo não encontrado no armazenamento', 404, {
          code: 'ARQUIVO_NAO_ENCONTRADO',
        });
      }

      return {
        stream: response.readableStreamBody,
        contentType: response.contentType,
        contentLength: response.contentLength,
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (isBlobNotFound(error)) {
        throw new AppError('Arquivo não encontrado no armazenamento', 404, {
          code: 'ARQUIVO_NAO_ENCONTRADO',
        });
      }

      throw new AppError('Não foi possível obter o arquivo do armazenamento', 502, {
        code: 'FALHA_BLOB_STORAGE',
      });
    }
  },

  /**
   * Remove um blob do container. Usado apenas como compensação no upload
   * (rollback best-effort quando a gravação no banco falha). A rota de exclusão
   * da API é *soft delete* e preserva o blob — ela não chama este método.
   */
  async deleteBlob(blobName: string): Promise<void> {
    try {
      await getContainerClient().getBlockBlobClient(blobName).deleteIfExists();
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError('Não foi possível remover o arquivo do armazenamento', 502, {
        code: 'FALHA_BLOB_STORAGE',
      });
    }
  },
};
