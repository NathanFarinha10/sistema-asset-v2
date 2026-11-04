/**
 * Carrega a exportação do sistema anterior como reconstrução (pacote carteiras-reconstrucao).
 *
 * Uso (com o banco no ar):
 *   npm run investment:load-reconstruction -- <pasta exportacao>
 *
 * A pasta é a `exportacao/` do zip de dados. Cada `carteiras/<cnpj>.jsonl` é conferido contra
 * o sha256 do `manifesto.json`, guardado como arquivo bruto da fonte `sistema_anterior` e
 * lido. É idempotente: o arquivo já recebido não é lido de novo, e a carteira já gravada é
 * pulada. No fim, as pendências da ingestão são sincronizadas com a fila.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { receiveLegacyExportFile } from '../../src/modules/investment/ingestion/services/ingestionService';
import { queueService } from '../../src/modules/task/queues/services/queueService';
import { prisma } from '../../src/shared/database/prisma';

interface Manifest {
  arquivos: { arquivo: string; sha256: string }[];
}

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (!dir) throw new Error('Informe a pasta exportacao/ do zip de dados.');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifesto.json'), 'utf8')) as Manifest;
  const files = manifest.arquivos.filter((a) => a.arquivo.startsWith('carteiras/'));

  for (const entry of files) {
    const started = Date.now();
    const summary = await receiveLegacyExportFile({
      bytes: readFileSync(join(dir, entry.arquivo)),
      originalName: entry.arquivo.replace('carteiras/', ''),
      userId: null,
      expectedSha256: entry.sha256,
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      summary.duplicate
        ? `= ${entry.arquivo}: já recebido`
        : `✓ ${entry.arquivo}: ${summary.portfolios} carteiras (${summary.inserted} novas, ${summary.skipped} já gravadas, ` +
            `${summary.insertedClosed} como versão anterior, ${summary.superseded} vigentes fechadas), ${summary.lines} linhas, ` +
            `${summary.pending} pendentes · ${seconds}s`,
    );
  }

  const sync = await queueService.syncIngestion(new Date(), { evento: 'carga_da_reconstrucao' });
  console.log('Fila (ingestão):', sync);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
