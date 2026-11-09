/**
 * Coleta o mercado: as séries do SGS, o Focus e a ETTJ da ANBIMA (pacote dashboard-geral, fase
 * B). Sem agendador interno (decisão do usuário de 09/11/2026): rode por cron externo ou pelo
 * botão em Dashboard Geral › Mercado.
 *
 * Uso (com o banco no ar):
 *   npm run market:collect
 */
import { marketService } from '../../src/modules/registration/market-references/services/marketService';
import { prisma } from '../../src/shared/database/prisma';

async function main(): Promise<void> {
  const { results } = await marketService.collect('script', null);
  for (const r of results) {
    const extra = r.revisions?.length ? `, ${r.revisions.length} revisão(ões) ignorada(s)` : '';
    console.log(
      r.ok
        ? `✓ ${r.item}: ${r.added} novo(s)${extra}; último ${r.lastDate ?? '—'}`
        : `✗ ${r.item}: ${r.error}`,
    );
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
