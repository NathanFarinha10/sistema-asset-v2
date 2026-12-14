import fs from 'node:fs';
import path from 'node:path';
import { FONT } from './theme';

/**
 * As fontes do documento: Manrope (corpo) e Lora (título de documento), em arquivos estáticos dos
 * pacotes `@fontsource`. O PDF não embute fonte variável, por isso não se usam as do frontend.
 */
const FILES: Record<string, { pkg: string; file: string }> = {
  [FONT.light]: { pkg: '@fontsource/manrope', file: 'manrope-latin-300-normal.woff' },
  [FONT.regular]: { pkg: '@fontsource/manrope', file: 'manrope-latin-400-normal.woff' },
  [FONT.medium]: { pkg: '@fontsource/manrope', file: 'manrope-latin-500-normal.woff' },
  [FONT.semibold]: { pkg: '@fontsource/manrope', file: 'manrope-latin-600-normal.woff' },
  [FONT.bold]: { pkg: '@fontsource/manrope', file: 'manrope-latin-700-normal.woff' },
  [FONT.document]: { pkg: '@fontsource/lora', file: 'lora-latin-400-normal.woff' },
};

const cache = new Map<string, Buffer>();

/** O conteúdo de cada fonte, lido uma vez por processo. */
export function fontBuffers(): Record<string, Buffer> {
  const out: Record<string, Buffer> = {};
  for (const [name, { pkg, file }] of Object.entries(FILES)) {
    let buffer = cache.get(name);
    if (!buffer) {
      const root = path.dirname(require.resolve(`${pkg}/package.json`));
      buffer = fs.readFileSync(path.join(root, 'files', file));
      cache.set(name, buffer);
    }
    out[name] = buffer;
  }
  return out;
}
