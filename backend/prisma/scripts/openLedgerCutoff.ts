/**
 * Abre o livro de uma classe no dia de corte (ADR 0003, adendo). Grava o saldo inicial e o
 * corte, e confere o livro do dia contra a carteira de origem.
 *
 * Uso (com o banco no ar):
 *   npm run ledger:open-cutoff -- <cnpj> <dia de corte> <fonte> "<motivo>"
 *
 * Exemplo (piloto DAMA, decisão do usuário de 05/11/2026):
 *   npm run ledger:open-cutoff -- 53866872000101 2026-09-24 memoria_de_calculo "Piloto do livro"
 */
import { openLedgerCutoff } from '../../src/modules/investment/ledger/services/ledgerService';
import { prisma } from '../../src/shared/database/prisma';

async function main(): Promise<void> {
  const [fundCnpj, cutoffDate, source, reason] = process.argv.slice(2);
  if (!fundCnpj || !cutoffDate || !source || !reason) {
    throw new Error('Uso: <cnpj> <dia de corte> <fonte> "<motivo>"');
  }
  const result = await openLedgerCutoff({ fundCnpj, cutoffDate, source, reason, userId: null });
  console.log(
    `✓ Livro aberto em ${cutoffDate}: ${result.legs} pernas, ${result.holdings} ativos, ` +
      `${result.quotas} cotas, PL R$ ${result.netAssets.toFixed(2)} (diferença ${result.difference.toFixed(2)})`,
  );
  console.log(
    `${result.reconciliation.matches ? '✓' : '✗'} Livro do dia × carteira de origem: ` +
      `${result.reconciliation.breaks.length} quebra(s)`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
