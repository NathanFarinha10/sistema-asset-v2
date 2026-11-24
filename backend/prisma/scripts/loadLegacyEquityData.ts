/**
 * Carrega os dados do Real Estate Equity do sistema anterior (pacote real-estate-equity, etapa 3):
 * o fluxo mensal por rubrica, os aportes e distribuições (capital MODELADO pela planilha, não
 * caixa), as marcações de NAV (a 100% do projeto), as medições de obra e vendas e os dados de cada
 * projeto (VGV, custo, unidades, fase). Cada projeto casa com o cadastro pelo código da planilha
 * (`rotulo_fonte`, fonte `sistema_anterior`), carregado na etapa 1.
 *
 * Sem `--aplicar`, só simula: mostra o que entraria, as pendências e a conferência (as rubricas
 * reproduzem a projeção da planilha?). Com `--aplicar`, guarda cada arquivo bruto pelo hash e grava
 * o lote numa transação. Carregar os mesmos arquivos de novo não faz nada; arquivos novos fecham o
 * conhecimento do que mudou, sem apagar.
 *
 * Uso (com o banco no ar), apontando para a pasta `exportacao` do pacote:
 *   npm run investment:load-legacy-equity-data -- ../docs/migracao/pacotes/real-estate-equity/exportacao
 *   npm run investment:load-legacy-equity-data -- <pasta> --aplicar
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { prisma } from '../../src/shared/database/prisma';
import { equityImportService } from '../../src/modules/investment/real-estate-equity/services/equityImportService';
import {
  LEGACY_EXPORT_FILES,
  parseLegacyExport,
} from '../../src/modules/investment/real-estate-equity/utils/legacyExportReader';
import { planEquityImport } from '../../src/modules/investment/real-estate-equity/utils/legacyImport';

async function main(): Promise<void> {
  const [folder, ...flags] = process.argv.slice(2);
  if (!folder) throw new Error('Uso: <pasta exportacao do pacote> [--aplicar]');
  const apply = flags.includes('--aplicar');

  const plan = planEquityImport(
    parseLegacyExport((name) => readFileSync(join(folder, name), 'utf8')),
  );
  const c = plan.counts;
  console.log(
    `Data de referência ${plan.referenceDate}: ${c.projects} projetos, ${c.flowRows} meses de fluxo, ` +
      `${c.movements} movimentos (modelados), ${c.valuations} marcações e ${c.measurements} medições.`,
  );
  const worst = [...plan.conference].sort((a, b) => b.maxDifference - a.maxDifference)[0];
  console.log(
    `Conferência: as rubricas reproduzem a projeção da planilha em ${plan.conference.length} projetos` +
      (worst
        ? `; maior diferença R$ ${worst.maxDifference.toFixed(2)} (${worst.projectCode}).`
        : '.'),
  );
  const byCode = new Map<string, number>();
  for (const finding of plan.findings)
    byCode.set(finding.code, (byCode.get(finding.code) ?? 0) + 1);
  for (const [code, count] of byCode) console.log(`  ! ${code}: ${count}`);
  for (const finding of plan.findings.filter((f) => (byCode.get(f.code) ?? 0) <= 3)) {
    console.log(`    ${finding.projectCode ?? '-'}: ${finding.message}`);
  }

  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --aplicar.');
    return;
  }

  const sources = LEGACY_EXPORT_FILES.map((name) => ({
    name,
    bytes: readFileSync(join(folder, name)),
    contentType: name.endsWith('.json') ? 'application/json' : 'text/csv',
  }));
  const outcome = await equityImportService.importPlan(plan, sources, null);
  if (outcome.status === 'already_imported') {
    console.log(`Estes arquivos já foram importados (lote ${outcome.batchId}): nada mudou.`);
    return;
  }
  console.log(
    `Lote ${outcome.batchId}: ${outcome.projects} projetos. Abriu ${JSON.stringify(outcome.opened)}; ` +
      `fechou o conhecimento de ${JSON.stringify(outcome.closed)}.`,
  );
  const missing = outcome.findings.filter((f) => f.code === 'projeto_sem_cadastro');
  for (const finding of missing) console.log(`  ! ${finding.message}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
