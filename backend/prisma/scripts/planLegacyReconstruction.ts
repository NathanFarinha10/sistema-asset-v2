/**
 * Ensaio da reconstrução (só leitura): monta as carteiras da exportação do sistema anterior
 * contra o cadastro gravado e mostra o que entraria, sem gravar nada.
 *
 * Uso (com o banco no ar):
 *   npm run investment:plan-reconstruction -- <pasta exportacao>
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { loadRegistrySnapshot } from '../../src/modules/investment/ingestion/repositories/registryReadRepository';
import { buildLegacyDraft } from '../../src/modules/investment/ingestion/utils/legacy/legacyDraft';
import { parseLegacyExport } from '../../src/modules/investment/ingestion/utils/legacy/legacyExport';
import { prisma } from '../../src/shared/database/prisma';

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (!dir) throw new Error('Informe a pasta exportacao/ do zip de dados.');
  const now = new Date();
  const registry = await loadRegistrySnapshot({ validAt: now, knownAt: now });

  const classMatch: Record<string, number> = {};
  const unmatched = new Map<string, number>();
  const totals = {
    carteiras: 0,
    pendentes: 0,
    linhas: 0,
    linhasCasadas: 0,
    caixa: 0,
    intraFundo: 0,
  };
  const checksAgree = { xml: { iguais: 0, diferentes: 0 }, memoria: { iguais: 0, diferentes: 0 } };

  for (const name of readdirSync(join(dir, 'carteiras')).sort()) {
    const parsed = parseLegacyExport(readFileSync(join(dir, 'carteiras', name), 'utf8'));
    if (parsed.status !== 'lido') throw new Error(`${name} recusado`);
    parsed.portfolios.forEach((portfolio, i) => {
      const draft = buildLegacyDraft(portfolio, registry, i + 1);
      totals.carteiras += 1;
      if (draft.status === 'pendente') totals.pendentes += 1;
      const key = `${draft.provenance?.source}:${draft.classMatch}`;
      classMatch[key] = (classMatch[key] ?? 0) + 1;
      for (const line of draft.lines) {
        totals.linhas += 1;
        if (line.block === 'caixa') totals.caixa += 1;
        else if (line.instrumentId) totals.linhasCasadas += 1;
        if (line.exposure === 'participacao_intra_fundo') totals.intraFundo += 1;
      }
      for (const issue of draft.issues) {
        if (issue.kind === 'linha_sem_par' || issue.kind === 'linha_em_conflito') {
          const id = `${portfolio.fundo_cnpj} · ${issue.kind} · ${issue.description}`;
          unmatched.set(id, (unmatched.get(id) ?? 0) + 1);
        }
      }
      const recomputed = draft.checks.filter((c) => c.severity === 'erro').every((c) => c.ok);
      const bucket = portfolio.origem === 'memoria' ? checksAgree.memoria : checksAgree.xml;
      if (recomputed === portfolio.conciliada) bucket.iguais += 1;
      else bucket.diferentes += 1;
    });
  }

  console.log('Totais:', totals);
  console.log('Subclasse por fonte e forma de casar:', classMatch);
  console.log('Conferências recalculadas × marcadas no sistema anterior:', checksAgree);
  console.log(`Linhas sem par ou em conflito (${unmatched.size} papéis distintos):`);
  for (const [id, count] of [...unmatched].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    console.log(`  ${count}× ${id}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
