/**
 * Importa as simulações de viabilidade do sistema anterior (pacote oportunidades). Só entra a
 * simulação real (FIDC High Brave, decisão do usuário de 16/11/2026), e só se o motor 1.0.0
 * conferir com o resultado de lá. A proveniência fica: id e autor originais, datas originais.
 *
 * Uso (com o banco no ar):
 *   npm run opportunity:load-legacy-products -- ../docs/migracao/pacotes/oportunidades/exportacao/simulacoes.json
 *
 * Rodar de novo não duplica: a simulação já importada (pelo id de lá) é pulada.
 */
import { readFileSync } from 'node:fs';

import { prisma } from '../../src/shared/database/prisma';
import * as repository from '../../src/modules/opportunity/products/repositories/productRepository';
import { planLegacyImport } from '../../src/modules/opportunity/products/utils/legacyImport';

async function main(): Promise<void> {
  const path = process.argv[2];
  if (!path) throw new Error('Informe o arquivo simulacoes.json da exportação.');
  const plan = planLegacyImport(JSON.parse(readFileSync(path, 'utf8')));
  for (const item of plan) {
    if (!item.matches) {
      console.log(`"${item.name}" não confere com o sistema anterior e ficou de fora:`, item.check);
      continue;
    }
    if (await repository.findByLegacyId(item.legacyId)) {
      console.log(`"${item.name}" já foi importada.`);
      continue;
    }
    const id = await repository.createSimulation({
      name: item.name,
      fundType: item.premissas.tipo,
      createdBy: null,
      createdAt: item.createdAt,
      legacyId: item.legacyId,
      legacyAuthor: item.author ?? undefined,
      version: {
        methodology: '1.0.0',
        assumptions: item.premissas,
        summary: item.summary,
        note: 'Importada do sistema anterior (pacote oportunidades), com a metodologia de lá.',
        recordedBy: null,
        recordedAt: item.changedAt,
      },
    });
    console.log(`"${item.name}" importada (${id}); PL final ${item.check.pl}.`);
  }
}

main()
  .catch((error) => {
    console.error('Falha na importação:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
