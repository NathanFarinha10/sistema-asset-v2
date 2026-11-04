import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';

import { blobStorage } from './blobStorage';

/**
 * Arquivo bruto imutável (ADR 0007): o conteúdo é endereçado pelo SHA-256 dos bytes. Gravar
 * o mesmo conteúdo de novo não muda nada; gravar outro conteúdo na mesma chave é impossível,
 * porque a chave é o próprio hash.
 */
export interface RawFileStore {
  put(params: { key: string; bytes: Buffer; contentType: string }): Promise<void>;
  get(key: string): Promise<Buffer>;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Chave do bruto: `bruto/<fonte>/<2 primeiros do hash>/<hash>`. */
export function rawFileKey(source: string, sha256: string): string {
  return `bruto/${source}/${sha256.slice(0, 2)}/${sha256}`;
}

/** Pasta local, só no desenvolvimento (`RAW_FILES_STORAGE=local`). */
export function localRawFileStore(baseDir: string): RawFileStore {
  const pathOf = (key: string) => resolve(baseDir, ...key.split('/'));
  return {
    async put({ key, bytes }) {
      const path = pathOf(key);
      await mkdir(dirname(path), { recursive: true });
      try {
        await writeFile(path, bytes, { flag: 'wx' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        const stored = await readFile(path);
        if (!stored.equals(bytes)) {
          throw new AppError('O arquivo bruto guardado difere do enviado.', 500, {
            code: 'BRUTO_DIVERGENTE',
          });
        }
      }
    },
    async get(key) {
      try {
        return await readFile(pathOf(key));
      } catch {
        throw new AppError('Arquivo bruto não encontrado.', 404, { code: 'BRUTO_NAO_ENCONTRADO' });
      }
    },
  };
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** Container do Azure Blob Storage (produção). */
export const azureRawFileStore: RawFileStore = {
  async put({ key, bytes, contentType }) {
    await blobStorage.uploadBlob({ blobName: key, buffer: bytes, contentType });
  },
  async get(key) {
    const { stream } = await blobStorage.downloadBlob(key);
    return streamToBuffer(stream);
  },
};

export const rawFileStore: RawFileStore =
  env.rawFilesStorage === 'azure' ? azureRawFileStore : localRawFileStore(env.rawFilesDir);
