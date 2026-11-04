/**
 * Passa XMLs ANBIMA pelo pipeline da ingestão (pacote ingestao-xml-anbima), um a um.
 *
 * Uso:
 *   npm run investment:ingest-xml -- <arquivo.xml | pasta> [...]
 *
 * É o caminho para o backoffice carregar os XMLs brutos juntados com os administradores
 * enquanto a tela de Ingestão não existe. O mesmo arquivo (mesmo hash) não é lido duas
 * vezes; um arquivo diferente para o mesmo dia vira nova versão, e a anterior fica guardada.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';

import { receiveAnbimaFile } from '../../src/modules/investment/ingestion/services/ingestionService';
import { prisma } from '../../src/shared/database/prisma';

async function collect(paths: string[]): Promise<string[]> {
  const files: string[] = [];
  for (const path of paths) {
    if ((await stat(path)).isDirectory()) {
      const entries = await readdir(path);
      files.push(
        ...entries
          .filter((name) => extname(name).toLowerCase() === '.xml')
          .map((name) => join(path, name)),
      );
    } else {
      files.push(path);
    }
  }
  return files.sort();
}

async function main() {
  const paths = process.argv.slice(2);
  if (paths.length === 0) {
    console.error('Informe os arquivos ou a pasta: npm run investment:ingest-xml -- <caminho>');
    process.exit(1);
  }

  const totals = { lidos: 0, repetidos: 0, recusados: 0, carteiras: 0, pendentes: 0, achados: 0 };
  for (const path of await collect(paths)) {
    const summary = await receiveAnbimaFile({
      bytes: await readFile(path),
      originalName: basename(path),
      contentType: 'application/xml',
      userId: null,
    });
    if (summary.duplicate) {
      totals.repetidos += 1;
      console.log(`= ${basename(path)}: já recebido (execução ${summary.runId})`);
      continue;
    }
    if (summary.runStatus === 'REFUSED') {
      totals.recusados += 1;
      console.log(`✗ ${basename(path)}: recusado — ${summary.fileFindings[0]?.message}`);
      continue;
    }
    totals.lidos += 1;
    for (const position of summary.positions) {
      totals.carteiras += 1;
      if (position.status === 'pendente') totals.pendentes += 1;
      totals.achados += position.findings.length;
      console.log(
        `✓ ${basename(path)}: ${position.fundCnpj} ${position.headerIsin ?? '—'} ${position.positionDate}` +
          ` · ${position.status} (classe por ${position.classMatch})` +
          ` · ${position.reconciled ? 'concilia' : 'não concilia'} · ${position.lines} linhas` +
          ` · ${position.findings.length} achados`,
      );
      for (const finding of position.findings) {
        console.log(
          `    [${finding.severity}] ${finding.code} ${finding.path}: ${finding.message}`,
        );
      }
    }
    if (summary.superseded > 0)
      console.log(`    ${summary.superseded} versão(ões) anterior(es) do dia guardada(s)`);
  }
  console.log(JSON.stringify(totals));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
