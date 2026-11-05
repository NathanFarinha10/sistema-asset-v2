/**
 * Ensaio do livro (só leitura): abre o saldo inicial de um fundo numa carteira de fonte e o
 * confere contra outra carteira de fonte, mostrando as quebras. Nada é gravado.
 *
 * Uso:
 *   npm run ledger:plan-cutoff -- <cnpj> <dia de corte> <fonte do corte> [<dia da conferência> <fonte>]
 *
 * Exemplo (DAMA, corte no último XML, conferido na memória de 24/09):
 *   npm run ledger:plan-cutoff -- 53866872000101 2026-08-25 xml_anbima 2026-09-24 memoria_de_calculo
 */
import { sourcePortfolio } from '../../src/modules/investment/ledger/repositories/sourcePortfolioRepository';
import type { LedgerEntry } from '../../src/modules/investment/ledger/types/ledger.types';
import { openingBalanceFrom } from '../../src/modules/investment/ledger/utils/openingBalance';
import { bookAt } from '../../src/modules/investment/ledger/utils/positionEngine';
import { reconcileBook } from '../../src/modules/investment/ledger/utils/reconcile';
import { prisma } from '../../src/shared/database/prisma';

async function main(): Promise<void> {
  const [fundCnpj, cutoffDate, cutoffSource, checkDate, checkSource] = process.argv.slice(2);
  if (!fundCnpj || !cutoffDate || !cutoffSource) {
    throw new Error('Uso: <cnpj> <dia de corte> <fonte> [<dia da conferência> <fonte>]');
  }
  const cutoff = await sourcePortfolio({
    fundCnpj,
    positionDate: cutoffDate,
    source: cutoffSource,
  });
  if (!cutoff) throw new Error(`Sem carteira ${cutoffSource} de ${fundCnpj} em ${cutoffDate}.`);

  const opening = openingBalanceFrom(cutoff);
  if (!opening.ok) {
    console.log('✗ O saldo inicial não abre:');
    for (const problem of opening.problems) console.log(`  - ${problem}`);
    return;
  }
  console.log(
    `✓ Saldo inicial em ${cutoffDate} (${cutoffSource}): ${opening.legs.length} pernas, ` +
      `PL R$ ${opening.checkNetAssets.toFixed(2)} (diferença ${opening.difference.toFixed(2)})`,
  );

  if (!checkDate || !checkSource) return;
  const check = await sourcePortfolio({ fundCnpj, positionDate: checkDate, source: checkSource });
  if (!check) throw new Error(`Sem carteira ${checkSource} de ${fundCnpj} em ${checkDate}.`);
  const entry: LedgerEntry = {
    id: 'saldo-inicial',
    fundId: '',
    classId: '',
    kind: 'saldo_inicial',
    tradeDate: cutoffDate,
    settlementDate: null,
    description: 'Ensaio',
    legs: opening.legs,
    reversesId: null,
    recordedAt: new Date(0),
    recordedBy: null,
    source: 'reconstrucao',
    reconstruction: true,
  };
  const result = reconcileBook(bookAt([entry], checkDate, new Date()), check);
  console.log(
    `${result.matches ? '✓' : '✗'} Conferência em ${checkDate} (${checkSource}): ${result.breaks.length} quebra(s)`,
  );
  for (const b of result.breaks) {
    console.log(
      `  - ${b.kind}: ${b.description} · livro ${b.book ?? '—'} · fonte ${b.administrator ?? '—'} · diferença ${b.difference ?? '—'}`,
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
