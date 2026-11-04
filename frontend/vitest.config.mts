import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolve os aliases "@/..." (iguais aos do tsconfig) nos testes.
  resolve: {
    alias: [{ find: /^@\//, replacement: fileURLToPath(new URL('./', import.meta.url)) }],
  },
  test: {
    include: [
      'modules/**/tests/unit/**/*.test.ts',
      'modules/**/tests/unit/**/*.test.tsx',
      'modules/**/tests/unit/**/*.unit.test.ts',
      'modules/**/tests/unit/**/*.unit.test.tsx',
      'shared/tests/unit/**/*.test.ts',
      'shared/tests/unit/**/*.test.tsx',
    ],
    exclude: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/build/**',
      '**/out/**',
      'modules/**/tests/integration/**',
      'tests/e2e/**',
      '**/*.integration.test.*',
      '**/*.e2e.test.*',
    ],
    environment: 'node',
    globals: true,
    passWithNoTests: true,
  },
});
