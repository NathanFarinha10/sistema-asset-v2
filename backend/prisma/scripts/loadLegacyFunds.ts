/**
 * Carga inicial de fundos, subclasses e emissores a partir da exportação do sistema anterior.
 *
 * Uso (com o banco no ar):
 *   npm run registration:load-legacy-funds -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
 *
 * Lê `fundos.json` e `emissores.json`. Grava primeiro os fundos e as subclasses (uma transação)
 * e depois os emissores (outra), porque o emissor que é fundo da casa aponta para o fundo.
 * Cada parte roda uma vez: a que já foi feita é pulada, e a outra segue.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AppError } from '../../src/shared/errors';
import { prisma } from '../../src/shared/database/prisma';
import {
  fundIdsByCnpj,
  knownNamesFromFunds,
  planFundsFromExport,
  runFundLoad,
} from '../../src/modules/registration/fund-structures/services/fundLoadService';
import {
  planIssuersFromExport,
  runIssuerLoad,
} from '../../src/modules/registration/issuers/services/issuerLoadService';

const countByKind = (items: { kind: string }[]) =>
  items.reduce<Record<string, number>>((acc, item) => {
    acc[item.kind] = (acc[item.kind] ?? 0) + 1;
    return acc;
  }, {});

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (!dir) {
    throw new Error(
      'Informe a pasta da exportação. Ex.: npm run registration:load-legacy-funds -- <pasta>',
    );
  }
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const knownAt = new Date();

  const { plan: fundPlan, legacy } = planFundsFromExport(read('fundos.json'));
  try {
    const report = await runFundLoad(fundPlan, knownAt);
    console.log('Fundos e subclasses carregados.');
    console.table(report.written);
    console.log('Pendências de fundos:', countByKind(report.pendencies));
  } catch (error) {
    if (!(error instanceof AppError && error.code === 'FUND_LOAD_ALREADY_APPLIED')) throw error;
    console.log(`Fundos: ${error.message}. Seguindo para os emissores.`);
  }

  const issuerPlan = planIssuersFromExport(
    read('emissores.json'),
    knownNamesFromFunds(fundPlan, legacy),
  );
  const issuers = await runIssuerLoad(issuerPlan, await fundIdsByCnpj(), knownAt);
  console.log('Emissores carregados.');
  console.table(issuers.written);
  console.log('Pendências de emissores:', countByKind(issuers.pendencies));
}

main()
  .catch((error: unknown) => {
    console.error('Falha na carga:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
