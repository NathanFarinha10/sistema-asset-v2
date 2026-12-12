import { describe, expect, it } from 'vitest';

import { realEstateRouter } from '../../routes';

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: unknown[] };
}

/**
 * Cada rota tem só um controller no fim: autenticação, (capacidade), validação e o controller.
 * Um controller a mais na cadeia responde no lugar do certo (já aconteceu com `/ledger`).
 */
describe('rotas de imóveis', () => {
  const routes = (realEstateRouter as unknown as { stack: Layer[] }).stack.flatMap((layer) =>
    layer.route ? [layer.route] : [],
  );

  it('tem as rotas esperadas', () => {
    expect(routes.length).toBeGreaterThanOrEqual(20);
  });

  it.each(routes.map((r) => [Object.keys(r.methods)[0].toUpperCase(), r.path, r] as const))(
    '%s %s tem um único controller',
    (method, _path, route) => {
      // Leitura: authenticate + validateRequest + controller. Escrita: + capacidade.
      expect(route.stack).toHaveLength(method === 'GET' ? 3 : 4);
    },
  );
});
