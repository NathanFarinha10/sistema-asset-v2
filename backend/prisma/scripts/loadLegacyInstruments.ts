/**
 * Carga inicial do cadastro de instrumentos a partir da exportação do sistema anterior.
 *
 * Uso (com o banco no ar):
 *   npm run registration:load-legacy -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
 *
 * Lê `instrumentos.json` e `fundos.json`, monta o plano (`planInitialLoad`) e grava tudo
 * numa transação. Roda uma vez: se a carga já foi feita, recusa sem gravar nada.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { prisma } from '../../src/shared/database/prisma';
import {
  planFromExport,
  runInitialLoad,
} from '../../src/modules/registration/instruments/services/initialLoadService';

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (!dir) {
    throw new Error(
      'Informe a pasta da exportação. Ex.: npm run registration:load-legacy -- <pasta>',
    );
  }
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));

  const plan = planFromExport(read('instrumentos.json'), read('fundos.json'));
  const report = await runInitialLoad(plan, new Date());

  console.log('Carga inicial do cadastro de instrumentos concluída.');
  console.table(report.written);
  console.log(
    `Operações de caixa (não viraram instrumento): ${report.cashOperations.map((c) => c.label).join('; ')}`,
  );
  console.log(
    `Códigos compartilhados por lotes: ${report.sharedCodes.map((s) => `${s.value} (${s.legacyIds.length})`).join(', ')}`,
  );
  const byKind = report.pendencies.reduce<Record<string, number>>((acc, p) => {
    acc[p.kind] = (acc[p.kind] ?? 0) + 1;
    return acc;
  }, {});
  console.log('Pendências para a fila de dados:', byKind);
}

main()
  .catch((error: unknown) => {
    console.error('Falha na carga inicial:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
