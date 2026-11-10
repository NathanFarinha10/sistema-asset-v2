import type { RequestHandler } from 'express';
import multer from 'multer';

import { AppError } from '@shared/errors';

/**
 * Recebe um arquivo só, em memória (`multipart/form-data`, campo `field`). O arquivo fica em
 * `req.file`; quem guarda o bruto é o service (ADR 0007). Falta de arquivo (salvo com
 * `optional`), extensão fora da lista e tamanho acima do limite viram `AppError` com código
 * estável.
 */
export function uploadSingleFile(
  field: string,
  options: { maxBytes: number; extensions: string[]; optional?: boolean },
): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: options.maxBytes, files: 1 },
  }).single(field);

  return (req, res, next) => {
    upload(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError) {
        next(
          error.code === 'LIMIT_FILE_SIZE'
            ? new AppError(
                `O arquivo passa de ${Math.round(options.maxBytes / 1024 / 1024)} MB.`,
                413,
                { code: 'ARQUIVO_GRANDE_DEMAIS' },
              )
            : new AppError('Envie um arquivo só, no campo esperado.', 400, {
                code: 'ENVIO_INVALIDO',
              }),
        );
        return;
      }
      if (error) {
        next(error);
        return;
      }
      if (!req.file && options.optional) {
        next();
        return;
      }
      if (!req.file) {
        next(new AppError('Nenhum arquivo foi enviado.', 400, { code: 'ARQUIVO_AUSENTE' }));
        return;
      }
      const name = req.file.originalname.toLowerCase();
      if (!options.extensions.some((extension) => name.endsWith(extension))) {
        next(
          new AppError(`Envie um arquivo ${options.extensions.join(' ou ')}.`, 400, {
            code: 'TIPO_DE_ARQUIVO_INVALIDO',
          }),
        );
        return;
      }
      next();
    });
  };
}
