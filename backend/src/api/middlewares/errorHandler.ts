import type { ErrorRequestHandler } from 'express';

import { AppError } from '@shared/errors';
import { logger } from '@shared/logger';

type ErrorResponse = {
  success: false;
  error: {
    code: string;
    message: string;
    statusCode: number;
    path: string;
    method: string;
    timestamp: string;
    details?: AppError['details'];
  };
};

const INTERNAL_SERVER_ERROR_MESSAGE = 'Erro interno do servidor';

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  void next;

  const isAppError = error instanceof AppError;
  const statusCode = isAppError ? error.statusCode : 500;

  // Erros inesperados (não-AppError) são bugs: registramos a mensagem e o stack
  // completos no servidor para diagnóstico. A resposta HTTP continua genérica —
  // nada disso vaza para o cliente. AppError é fluxo de negócio esperado e não
  // polui o log de erros.
  if (!isAppError) {
    const err = error as Error;
    logger.error('unhandled_error', {
      path: req.originalUrl,
      method: req.method,
      name: err?.name ?? null,
      message: err?.message ?? String(error),
      stack: err?.stack ?? null,
    });
  }

  const response: ErrorResponse = {
    success: false,
    error: {
      code: isAppError ? error.code : 'INTERNAL_SERVER_ERROR',
      message: isAppError ? error.message : INTERNAL_SERVER_ERROR_MESSAGE,
      statusCode,
      path: req.originalUrl,
      method: req.method,
      timestamp: new Date().toISOString(),
    },
  };

  if (isAppError && error.details !== undefined) {
    response.error.details = error.details;
  }

  res.status(statusCode).json(response);
};
