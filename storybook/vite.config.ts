import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * A vitrine mostra os componentes REAIS de `frontend/shared/components/ui` (ADR 0010, adendo).
 * Só `next/link` e `next/navigation` são trocados por versões de vitrine, porque o Next não
 * roda dentro do Storybook.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: 'next/link', replacement: fromHere('./src/next-shims/link.tsx') },
      { find: 'next/navigation', replacement: fromHere('./src/next-shims/navigation.ts') },
      { find: /^@\//, replacement: fromHere('../frontend/') },
    ],
    // Uma cópia só de React: os componentes do frontend e a vitrine compartilham a mesma.
    dedupe: ['react', 'react-dom', 'lucide-react'],
  },
  server: {
    fs: { allow: [fromHere('..')] },
  },
});
