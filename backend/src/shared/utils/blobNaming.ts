import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

/**
 * Normaliza o nome original para um slug seguro de blob: remove acentos,
 * troca espaços/caracteres especiais por hífen e limita o tamanho. Mantém a
 * extensão original separada para recompor o nome armazenado.
 */
const slugify = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/**
 * Gera um nome único e ordenável para o blob no formato
 * `${timestamp}-${uuid}-${slug}${ext}`, evitando colisões e preservando uma
 * pista legível do nome original. Compartilhado entre os módulos que gravam no
 * blob storage (documentos de cliente e anexos de card).
 */
export const buildStoredName = (originalName: string): string => {
  const extension = extname(originalName).toLowerCase();
  const baseName = originalName.slice(0, originalName.length - extension.length);
  const slug = slugify(baseName) || 'arquivo';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  return `${timestamp}-${randomUUID()}-${slug}${extension}`;
};
