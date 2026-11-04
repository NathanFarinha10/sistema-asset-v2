import type { RequestHandler } from 'express';

import { AppError } from '@shared/errors';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError('Rota não encontrada', 404, {
      code: 'ROUTE_NOT_FOUND',
      details: {
        path: req.originalUrl,
        method: req.method,
      },
    }),
  );
};
