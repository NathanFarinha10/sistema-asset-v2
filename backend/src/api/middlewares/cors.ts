import cors, { type CorsOptions } from 'cors';
import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';

/**
 * CORS configurado para suportar autenticação via cookie httpOnly.
 *
 * - `credentials: true` permite que o navegador envie e receba o cookie `token`.
 * - Quando `CORS_ORIGIN` está definido, somente as origens listadas são aceitas;
 *   caso contrário, a origem da requisição é refletida (conveniente em
 *   desenvolvimento). Não é possível usar `*` junto com credenciais.
 */
const corsOptions: CorsOptions = {
  origin: env.corsOrigins ?? true,
  credentials: true,
};

export const corsMiddleware: RequestHandler = cors(corsOptions);
