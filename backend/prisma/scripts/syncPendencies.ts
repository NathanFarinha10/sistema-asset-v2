/**
 * Sincroniza as pendências de dado com a fila do backoffice (pacote filas-de-atividades).
 *
 * Uso (com o banco no ar):
 *   npm run task:sync-pendencies -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
 *
 * - **Cadastro:** recomputa os planos das cargas iniciais (instrumentos, fundos e
 *   emissores) a partir da exportação e junta as propostas de união ainda sem decisão.
 * - **Ingestão:** lê os achados vigentes dos arquivos recebidos.
 *
 * É idempotente: o mesmo problema não abre outro item, e o que sumiu é fechado pela regra.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { prisma } from '../../src/shared/database/prisma';
import { planFromExport } from '../../src/modules/registration/instruments/services/initialLoadService';
import {
  knownNamesFromFunds,
  planFundsFromExport,
} from '../../src/modules/registration/fund-structures/services/fundLoadService';
import { planIssuersFromExport } from '../../src/modules/registration/issuers/services/issuerLoadService';
import { queueService } from '../../src/modules/task/queues/services/queueService';
import type { LoadFinding } from '../../src/modules/task/queues/utils/fromLoadReports';

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (!dir) {
    throw new Error(
      'Informe a pasta da exportação do cadastro. Ex.: npm run task:sync-pendencies -- <pasta>',
    );
  }
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const now = new Date();

  const instruments = planFromExport(read('instrumentos.json'), read('fundos.json'));
  const { plan: funds, legacy } = planFundsFromExport(read('fundos.json'));
  const issuers = planIssuersFromExport(read('emissores.json'), knownNamesFromFunds(funds, legacy));
  const findings: LoadFinding[] = [
    ...instruments.pendencies,
    ...funds.pendencies,
    ...issuers.pendencies,
  ];

  const registration = await queueService.syncRegistration(findings, now, {
    evento: 'sincronizacao_por_script',
    exportacao: dir,
  });
  console.log('Cadastro:', registration);

  const ingestion = await queueService.syncIngestion(now, { evento: 'sincronizacao_por_script' });
  console.log('Ingestão:', ingestion);
}

main()
  .catch((error: unknown) => {
    console.error('Falha na sincronização:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
