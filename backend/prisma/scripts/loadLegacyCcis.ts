/**
 * Carrega as CCIs do sistema anterior (pacote gestao-de-ccis, etapa 1): o cadastro de cada CCI
 * (instrumento `cci`, mesa de crédito, com o rótulo da servicer e o CETIP quando há), o fato datado
 * da servicer, as correções do analista, a etapa de execução e os veículos com o vínculo ao fundo.
 * Rating, provisão e indicadores NÃO entram: são derivados e nascem do motor de crédito (ver
 * `modules/investment/underlyings/utils/legacyCreditLoad.ts`).
 *
 * A pasta `exportacao` do pacote tem `veiculos.json` e, em `privado/` (fora do git, tem nome de
 * devedor), `ccis.json` e `aceitacao.json`. A data de referência vem de `aceitacao.json` ou de
 * `--referencia AAAA-MM-DD`.
 *
 * Sem `--aplicar`, só simula: mostra o plano e as pendências. Com `--aplicar`, cria o que falta no
 * cadastro, guarda cada arquivo bruto pelo hash e grava o lote numa transação. Carregar os mesmos
 * arquivos de novo não faz nada; arquivos novos fecham o conhecimento do que mudou, sem apagar.
 *
 * Uso (com o banco no ar):
 *   npm run investment:load-legacy-ccis -- ../docs/migracao/pacotes/gestao-de-ccis/exportacao
 *   npm run investment:load-legacy-ccis -- <pasta> --aplicar
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { prisma } from '../../src/shared/database/prisma';
import { instrumentWriteService } from '../../src/modules/registration/instruments/services/instrumentWriteService';
import * as repository from '../../src/modules/investment/underlyings/repositories/creditRepository';
import { creditImportService } from '../../src/modules/investment/underlyings/services/creditImportService';
import { planCreditLoad } from '../../src/modules/investment/underlyings/utils/legacyCreditLoad';
import {
  CREDIT_EXPORT_FILES,
  parseLegacyCreditExport,
} from '../../src/modules/investment/underlyings/utils/legacyCreditReader';

/** O arquivo vem de `<pasta>/privado/` (nome de devedor) ou, se não houver, de `<pasta>/`. */
function locate(folder: string, name: string): string | null {
  for (const path of [join(folder, 'privado', name), join(folder, name)]) {
    if (existsSync(path)) return path;
  }
  return null;
}

function referenceDate(folder: string, flags: string[]): string {
  const flag = flags.find((f) => f.startsWith('--referencia='))?.split('=')[1];
  if (flag) return flag;
  const path = locate(folder, 'aceitacao.json');
  if (!path) throw new Error('Sem aceitacao.json: informe --referencia=AAAA-MM-DD.');
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { data_de_referencia?: string };
  if (!parsed.data_de_referencia) throw new Error('aceitacao.json não traz data_de_referencia.');
  return parsed.data_de_referencia;
}

async function main(): Promise<void> {
  const [folder, ...flags] = process.argv.slice(2);
  if (!folder)
    throw new Error('Uso: <pasta exportacao do pacote> [--referencia=AAAA-MM-DD] [--aplicar]');
  const apply = flags.includes('--aplicar');

  const readFile = (name: string) => {
    const path = locate(folder, name);
    return path ? readFileSync(path, 'utf8') : null;
  };
  const input = parseLegacyCreditExport(readFile, referenceDate(folder, flags));
  const plan = planCreditLoad(input, await repository.registryOfCcis());

  const c = plan.counts;
  console.log(
    `Data de referência ${plan.referenceDate}: ${c.contracts} CCIs (${c.toCreate} a criar, ` +
      `${c.alreadyInRegistry} já no cadastro), saldo devedor R$ ${c.totalBalance.toFixed(2)}, ` +
      `${c.vehicles} veículos (${c.vehiclesWithFund} com fundo), ${c.corrections} correções, ` +
      `${c.executions} etapas de execução (${c.executionsWithoutDate} sem data), ` +
      `${c.analysis} decisões de análise, ${c.collaterals} colaterais, ${c.transfers} repasses.`,
  );
  const byCode = new Map<string, number>();
  for (const finding of plan.findings)
    byCode.set(finding.code, (byCode.get(finding.code) ?? 0) + 1);
  for (const [code, count] of byCode) console.log(`  ! ${code}: ${count}`);
  for (const finding of plan.findings.filter((f) => (byCode.get(f.code) ?? 0) <= 3)) {
    console.log(`    ${finding.contractCode ?? '-'}: ${finding.message}`);
  }
  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --aplicar.');
    return;
  }

  // 1. Os cadastros que faltam e os identificadores que o cadastro ainda não tem.
  const ids = new Map<string, string>();
  let created = 0;
  let identifiersAdded = 0;
  for (const contract of plan.contracts) {
    if (contract.instrumentId) {
      ids.set(contract.code, contract.instrumentId);
      for (const identifier of contract.identifiersToAdd) {
        await instrumentWriteService.addIdentifier(contract.instrumentId, identifier, null);
        identifiersAdded += 1;
      }
      continue;
    }
    const id = await instrumentWriteService.create(
      {
        name: contract.name,
        category: 'cci',
        desk: 'credito',
        issuerCnpj: null,
        notes: null,
        validFrom: null,
        identifiers: contract.identifiers,
      },
      null,
    );
    ids.set(contract.code, id);
    created += 1;
  }

  // 2. O lote: veículos, fatos, correções e etapas de execução.
  const sources = [...CREDIT_EXPORT_FILES.required, ...CREDIT_EXPORT_FILES.optional].flatMap(
    (name) => {
      const path = locate(folder, name);
      return path ? [{ name, bytes: readFileSync(path), contentType: 'application/json' }] : [];
    },
  );
  const outcome = await creditImportService.importPlan(plan, ids, sources, null);
  console.log(
    `Cadastro: ${created} instrumentos novos, ${identifiersAdded} identificadores novos.`,
  );
  if (outcome.status === 'already_imported') {
    console.log(`Estes arquivos já foram importados (lote ${outcome.batchId}): nada mudou.`);
    return;
  }
  console.log(
    `Lote ${outcome.batchId}: ${outcome.contracts} CCIs. Fatos: abriu ${outcome.facts.opened}, ` +
      `fechou ${outcome.facts.closed}; correções: abriu ${outcome.corrections.opened}, fechou ` +
      `${outcome.corrections.closed}; etapas: ${outcome.executions.opened}; análise: abriu ` +
      `${outcome.analysis.opened}, fechou ${outcome.analysis.closed}; colateral: abriu ` +
      `${outcome.collaterals.opened}, fechou ${outcome.collaterals.closed}; repasses: ` +
      `${outcome.transfers.opened}; veículos: abriu ${outcome.vehicles.opened}.`,
  );
  for (const finding of outcome.findings.filter((f) =>
    ['cci_sem_cadastro', 'fundo_nao_encontrado'].includes(f.code),
  )) {
    console.log(`  ! ${finding.message}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
