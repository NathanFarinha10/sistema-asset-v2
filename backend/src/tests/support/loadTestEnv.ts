import { resolve } from 'node:path';

import dotenv from 'dotenv';

/**
 * Roda em cada worker do Vitest ANTES dos imports do arquivo de teste, porque
 * `@shared/config/env` lê o ambiente no carregamento do módulo. Os valores de
 * `.env.example` bastam: os testes unitários e de integração não abrem conexão
 * com o banco. Um `.env.test` local, se existir, tem precedência.
 */
dotenv.config({ path: resolve(process.cwd(), '.env.example'), quiet: true });
dotenv.config({ path: resolve(process.cwd(), '.env.test'), override: true, quiet: true });
process.env.NODE_ENV = 'test';
