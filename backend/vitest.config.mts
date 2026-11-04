import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

/**
 * Testes unitários (`modules/**\/tests/unit`, `shared/**`) e de integração
 * (`src/tests/integration`). Nenhum deles toca o banco: o `npm test` roda em
 * qualquer máquina, sem Docker. Testes e2e contra Postgres entram com o primeiro
 * módulo de negócio, numa configuração própria.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@modules': resolve(import.meta.dirname, 'src/modules'),
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@config': resolve(import.meta.dirname, 'src/shared/config'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['dist/**', 'node_modules/**'],
    setupFiles: ['src/tests/support/loadTestEnv.ts'],
    pool: 'forks',
  },
});
